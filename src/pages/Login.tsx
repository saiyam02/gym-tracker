import { useState } from 'react';
import { useAuth } from '../lib/auth';

export default function Login() {
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      // Pre-check so a misconfigured provider shows a clear message instead of a raw JSON page.
      const url = import.meta.env.VITE_SUPABASE_URL as string;
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
      const settings = await res.json();
      if (!settings?.external?.google) {
        setError('Google sign-in is not enabled in Supabase yet. Go to Authentication → Sign In / Providers → Google, turn it on, paste the Client ID & Secret and click Save.');
        setBusy(false);
        return;
      }
      await signIn();
    } catch {
      setError("Couldn't reach the server. Check your internet connection and try again.");
      setBusy(false);
    }
  };

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-screen max-w-lg flex-col px-6">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-accent text-4xl">🏋️</div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">Gym Tracker</h1>
        <p className="mt-2 max-w-xs text-muted">Log every lift, beat your PRs, and never forget your weights again.</p>
        <div className="mt-8 grid w-full max-w-xs gap-2 text-left text-sm">
          {['📝 Fast set logging with last-time pre-fill', '🏆 Automatic PRs & confetti', '🔥 Weekly streaks & badges', '📖 How-to guide for every exercise', '☁️ Synced and backed up'].map((t) => (
            <div key={t} className="rounded-xl border border-line bg-card px-3 py-2.5">{t}</div>
          ))}
        </div>
      </div>
      {error && <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
      <button
        onClick={go}
        disabled={busy}
        className="mb-8 flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-4 text-lg font-semibold text-black active:scale-[.98] disabled:opacity-60"
      >
        <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
    </div>
  );
}
