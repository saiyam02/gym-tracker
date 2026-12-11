// Supabase Edge Function:
//   1) mode = 'label' : Exact OCR transcription of a UK/EU/US back-of-pack nutrition table
//   2) mode = 'meal'  : Visual + text meal ingredient & macro breakdown with cooking-oil adjustment
//
// Deploy:  supabase functions deploy analyze-food
// Secret:  supabase secrets set GEMINI_API_KEY=your-key   (optional: GEMINI_MODEL=gemini-2.5-flash)

import { hasAiQuota, recordAiUsage } from '../_shared/rateLimit.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const key = Deno.env.get('GEMINI_API_KEY')?.trim();
    if (!key) return json({ error: 'GEMINI_API_KEY secret is not set on Supabase yet.' }, 500);
    const dailyLimit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 5);
    const quota = await hasAiQuota(req, dailyLimit);
    if (!quota.ok) return json({ error: quota.error }, quota.status);
    const model = (Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash').trim();

    const body = await req.json();
    const { mode, image, mime = 'image/jpeg', description = '', oilLevel = 'home' } = body;

    if (mode === 'label') {
      if (!image) return json({ error: 'No label photo provided' }, 400);
      const prompt = `You are an exact nutrition-label OCR parser (supporting UK/EU per-100g labels and US per-serving labels).
Read the nutrition facts table in the image carefully.
CRITICAL RULES:
- UK/EU labels show both kJ and kcal on the Energy row (e.g. "1720 kJ / 410 kcal"). ALWAYS extract kcal, NEVER kJ.
- If per-100g values are printed, return them directly in kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g.
- If ONLY per-serving values are printed and serving weight in grams is shown (e.g. "Serving size 30g"), convert to per-100g (multiply by 100 / serving_g) AND populate serving_name + serving_g.
- Double check that kcal_100g roughly matches 4*protein_100g + 4*carbs_100g + 9*fat_100g + 2*fiber_100g.
Respond ONLY with JSON:
{
  "name": "Product name if visible, else 'Scanned Food'",
  "brand": "Brand if visible or null",
  "kcal_100g": number,
  "protein_100g": number,
  "carbs_100g": number,
  "fat_100g": number,
  "fiber_100g": number | null,
  "serving_name": "e.g. '1 bar' or '1 scoop' or null",
  "serving_g": number | null
}`;

      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: image } }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      });
      if (!r.ok) return json({ error: `Gemini API error (${r.status})`, detail: await r.text() }, 502);
      const out = await r.json();
      const text = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed.kcal_100g !== 'number' || Number.isNaN(parsed.kcal_100g)) {
        return json({ error: "Couldn't read a nutrition label in that photo. Try a sharper close-up or use Search / Barcode." }, 422);
      }
      await recordAiUsage(req, dailyLimit);
      return json(parsed);
    }

    // mode === 'meal'
    const desc = String(description).trim();
    if (!image && desc.length < 3) return json({ error: 'Add a photo or describe what you ate (e.g. "2 eggs & 2 slices toast").' }, 400);

    const oilNote =
      oilLevel === 'light' ? 'Cooking style: LIGHT / AIR-FRIED / MINIMAL OIL (0-3g added cooking fat unless visible).'
      : oilLevel === 'restaurant' ? 'Cooking style: RESTAURANT / TAKEAWAY (account realistically for hidden cooking oil, butter, ghee, or cream typically used in UK restaurants/takeaways).'
      : 'Cooking style: HOME-COOKED (moderate, typical home cooking oil/butter ~1-2 tsp per serving where applicable).';

    const prompt = `You are a clinical sports nutritionist estimating the edible weights and macronutrients of a meal.
${oilNote}
User description (if any): "${desc.slice(0, 500)}"
STRICT VALIDITY RULE:
- If there is NO food/drink visible in the photo (when a photo is given) AND/OR the text is gibberish, random letters, not a real food/drink, or way too vague to estimate honestly (e.g. "asdf", "hello", "lunch", "food", "something"):
  DO NOT invent or guess a standard meal! Return ONLY:
  {"valid": false, "reason": "Describe what you ate more clearly (e.g. 'chicken curry with 1 cup rice') or snap a clear photo — or use Search / Barcode."}
- Otherwise set "valid": true and break the meal down into individual components (include cooking oil/ghee/sauce as its own item or folded accurately into the dish, and note which).
Use realistic cooked/edible gram weights (do NOT confuse dry rice/pasta with cooked weight).
Verify for every item that kcal ≈ 4*protein + 4*carbs + 9*fat.
Set confidence_pct to your honest +/- uncertainty percentage (typically 15 for simple whole foods, 20-25 for mixed curries/restaurant dishes).
Respond ONLY with JSON:
{
  "valid": true,
  "meal_title": "Short summary name",
  "confidence_pct": number,
  "notes": "1 short sentence explaining key assumptions (e.g. portion size & oil)",
  "items": [
    {
      "name": "Component name (specify cooked/grilled/etc.)",
      "grams": number,
      "kcal": number,
      "protein": number,
      "carbs": number,
      "fat": number,
      "fiber": number
    }
  ]
}`;

    const parts: Record<string, unknown>[] = [{ text: prompt }];
    if (image) parts.push({ inline_data: { mime_type: mime, data: image } });

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!r.ok) return json({ error: `Gemini API error (${r.status})`, detail: await r.text() }, 502);
    const out = await r.json();
    const text = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    const parsed = JSON.parse(text);
    if (parsed?.valid === false || !Array.isArray(parsed?.items) || parsed.items.length === 0) {
      return json({
        error: parsed?.reason || "Couldn't identify a meal — describe what you ate more clearly, add a clear photo, or use Search / Barcode.",
      }, 422);
    }
    await recordAiUsage(req, dailyLimit);
    return json(parsed);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
