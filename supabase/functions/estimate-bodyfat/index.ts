// Supabase Edge Function: estimate body-fat % range from a photo using Gemini vision.
// Deploy:  supabase functions deploy estimate-bodyfat
// Secret:  supabase secrets set GEMINI_API_KEY=your-key   (optional: GEMINI_MODEL=gemini-2.5-flash)
//
// JWT verification is on by default, so only signed-in users of your app can call it.
// The photo is sent to the Gemini API for analysis and is not stored by this function.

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
    if (!key) return json({ error: 'GEMINI_API_KEY secret is not set on the server.' }, 500);
    const dailyLimit = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 5);
    const quota = await hasAiQuota(req, dailyLimit);
    if (!quota.ok) return json({ error: quota.error }, quota.status);
    const model = (Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash').trim();

    const { image, mime = 'image/jpeg', sex, age, height_cm, weight_kg, ethnicity } = await req.json();
    if (!image || typeof image !== 'string') return json({ error: 'No image provided' }, 400);
    if (image.length > 8_000_000) return json({ error: 'Image too large' }, 413);

    const prompt = `You are a careful fitness professional estimating body-fat percentage from a photo.
Person: sex=${sex ?? 'unknown'}, age=${age ?? 'unknown'}, height=${height_cm ?? '?'} cm, weight=${weight_kg ?? '?'} kg, ethnicity=${ethnicity ?? 'unknown'}.
Visually assess muscle definition, abdominal/waist fat, love handles, chest, arms and face, and compare against standard visual body-fat reference charts.
Account for ethnicity (e.g. South Asians typically carry more fat at the same appearance/BMI).
Be honest and conservative: photo estimates are typically ±4-6%. Do not flatter.
If the image does not clearly show a person's torso, set confidence to "low" and explain in notes.
Respond ONLY with JSON: {"estimate": number, "low": number, "high": number, "confidence": "low"|"medium"|"high", "notes": "1-2 short sentences on what you observed, no body-shaming"}`;

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (!r.ok) return json({ error: `Gemini API error (${r.status})`, detail: await r.text() }, 502);
    const out = await r.json();
    const text = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    const parsed = JSON.parse(text);
    const num = (v: unknown) => Math.min(60, Math.max(3, Number(v)));
    await recordAiUsage(req, dailyLimit);
    return json({
      estimate: num(parsed.estimate),
      low: num(parsed.low),
      high: num(parsed.high),
      confidence: ['low', 'medium', 'high'].includes(parsed.confidence) ? parsed.confidence : 'low',
      notes: String(parsed.notes ?? '').slice(0, 400),
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
