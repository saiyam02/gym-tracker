// Two-step daily AI quota:
//   1) `hasAiQuota` checks today's count BEFORE calling Gemini (doesn't charge on failed/invalid calls)
//   2) `recordAiUsage` atomically increments today's count AFTER Gemini returns a valid result.
const todayUtc = () => new Date().toISOString().slice(0, 10);

export async function hasAiQuota(req: Request, dailyLimit = 5): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const auth = req.headers.get('authorization');
  if (!url || !anon || !auth) return { ok: true };

  try {
    const r = await fetch(`${url}/rest/v1/ai_usage?day=eq.${todayUtc()}&select=count`, {
      headers: { apikey: anon, Authorization: auth },
    });
    if (!r.ok) return { ok: true };
    const rows = (await r.json()) as { count?: number }[];
    const used = rows?.[0]?.count ?? 0;
    if (used >= dailyLimit) {
      return {
        ok: false,
        status: 429,
        error: `Daily AI limit reached (${dailyLimit}/day). Try again tomorrow or use Barcode / Search.`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export async function recordAiUsage(req: Request, dailyLimit = 5): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const auth = req.headers.get('authorization');
  if (!url || !anon || !auth) return;
  try {
    await fetch(`${url}/rest/v1/rpc/consume_ai_quota`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: auth },
      body: JSON.stringify({ daily_limit: dailyLimit }),
    });
  } catch {
    /* best effort */
  }
}
