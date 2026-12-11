// Checks and increments the signed-in user's daily AI quota via Supabase RPC (uses caller's JWT).
export async function checkAiQuota(req: Request, dailyLimit = 5): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const auth = req.headers.get('authorization');
  if (!url || !anon || !auth) return { ok: true }; // local dev fallback

  try {
    const r = await fetch(`${url}/rest/v1/rpc/consume_ai_quota`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anon,
        Authorization: auth,
      },
      body: JSON.stringify({ daily_limit: dailyLimit }),
    });
    if (!r.ok) return { ok: true }; // don't break if 007_ai_limits.sql wasn't run yet
    const data = (await r.json()) as { allowed?: boolean; used?: number; limit?: number };
    if (data?.allowed === false) {
      return {
        ok: false,
        status: 429,
        error: `Daily AI limit reached (${data.limit ?? dailyLimit}/day). Try again tomorrow or use Barcode / Search.`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}
