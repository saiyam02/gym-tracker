import { Check, Flame, Lock, Mail, Sparkles, Trophy, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { InAppBrowserBanner, InstallHeaderPill, InstallLoginButton } from '../components/InstallPrompt';
import { Button, cx, Sheet } from '../components/ui';
import { useAuth } from '../lib/auth';

const SLIDE_MS = 3800;

const SLIDES = [
  {
    tag: '870+ Exercises · Smart Memory',
    title: 'Never forget what you lifted last week',
    sub: 'Pre-fills your exact last weights, nudges progressive overload, and celebrates every real PR.',
  },
  {
    tag: 'Streaks Built for Real Lifters',
    title: 'Close weekly rings — rest days included',
    sub: 'Train 3× or 6× a week: hit your personal goal without daily-grid guilt or broken streaks on rest days.',
  },
  {
    tag: 'Honest Body & Muscle Science',
    title: 'See muscle gained, fat lost & what held you back',
    sub: 'Smoothed weight trend + research-backed muscle model that pinpoints whether volume, protein or sleep limited you.',
  },
  {
    tag: 'Barcode · Global & UK/Desi Foods · AI Scan',
    title: 'Nutrition that adapts to your metabolism',
    sub: 'Log meals in seconds with raw/cooked accuracy and unlock personal Adaptive TDEE from your real results.',
  },
] as const;

export default function Login() {
  const { signIn, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((i) => (i + 1) % SLIDES.length), SLIDE_MS);
    return () => clearInterval(t);
  }, [paused, active]);

  const pickSlide = (idx: number) => {
    setActive(idx);
    setPaused(true);
    // resume auto-play after 8s of inactivity
  };

  useEffect(() => {
    if (!paused) return;
    const t = setTimeout(() => setPaused(false), 8000);
    return () => clearTimeout(t);
  }, [paused, active]);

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

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailErr(null);
    setEmailMsg(null);
    if (!email.trim() || !email.includes('@')) {
      setEmailErr('Please enter a valid email address.');
      return;
    }
    if (authMode !== 'reset' && password.length < 6) {
      setEmailErr('Password must be at least 6 characters.');
      return;
    }
    setEmailBusy(true);
    try {
      if (authMode === 'reset') {
        const res = await resetPassword(email);
        if (res.error) setEmailErr(res.error);
        else setEmailMsg('Password reset link sent! Check your inbox (and spam folder).');
      } else if (authMode === 'signup') {
        const res = await signUpWithEmail(email, password, name);
        if (res.error) setEmailErr(res.error);
        else if (res.needsVerification) {
          setEmailMsg(`Verification link sent to ${email.trim()}. Tap the link in your email to finish signing in.`);
        }
      } else {
        const res = await signInWithEmail(email, password);
        if (res.error) setEmailErr(res.error);
      }
    } finally {
      setEmailBusy(false);
    }
  };

  const slide = SLIDES[active];
  const refName =
    new URLSearchParams(window.location.search).get('ref')?.trim() ||
    sessionStorage.getItem('korsen:ref_name')?.trim() ||
    null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg text-white">
      {/* Ambient animated background orbs + subtle dot grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'radial-gradient(ellipse at 50% 28%, black 20%, transparent 72%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 28%, black 20%, transparent 72%)',
        }}
      />
      <div className="animate-float-slow pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-accent/18 blur-[90px]" />
      <div className="animate-float-slow-rev pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-sky-500/14 blur-[95px]" />
      <div className="animate-float-slow pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-accent/10 blur-[90px]" />

      <div className="pt-safe pb-safe relative mx-auto flex min-h-screen max-w-lg flex-col justify-between px-5">
        {/* Top brand bar */}
        <header className="flex items-center justify-between pt-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-accent/40 bg-accent/15 shadow-[0_0_24px_rgba(198,244,50,0.25)]">
              <svg viewBox="0 0 512 512" className="h-6 w-6" aria-hidden>
                <g fill="#c6f432">
                  <rect x="96" y="236" width="320" height="40" rx="10" />
                  <rect x="116" y="156" width="54" height="200" rx="16" />
                  <rect x="342" y="156" width="54" height="200" rx="16" />
                  <rect x="64" y="192" width="42" height="128" rx="14" />
                  <rect x="406" y="192" width="42" height="128" rx="14" />
                </g>
              </svg>
            </div>
            <div>
              <div className="text-base font-extrabold tracking-tight">
                Korsen<span className="text-accent">.</span>
              </div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted">Lift · Fuel · Transform</div>
            </div>
          </div>
          <InstallHeaderPill
            fallback={
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                Free & Offline-First
              </span>
            }
          />
        </header>

        <InAppBrowserBanner className="mt-3" />

        {/* Hero copy + Interactive Live Showcase */}
        <main className="my-auto py-5">
          {refName && (
            <div className="mb-3 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/12 px-3 py-1 text-xs font-semibold text-accent">
                🔥 Inspired by {refName}&apos;s progress? Start yours free
              </span>
            </div>
          )}
          <div className="text-center">
            <h1 className="text-[30px] font-extrabold leading-[1.12] tracking-tight sm:text-4xl">
              Stop guessing.
              <br />
              <span className="bg-gradient-to-r from-accent via-lime-300 to-emerald-300 bg-clip-text text-transparent">
                Start seeing real gains.
              </span>
            </h1>
            <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-muted">
              Fast workout tracking, accurate macros & honest body science — built so you never forget your weights or quit after month one.
            </p>
          </div>

          {/* Interactive animated feature stage */}
          <div
            className="mt-5 rounded-3xl border border-white/10 bg-card/85 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-md"
            onTouchStart={(e) => {
              touchX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchX.current == null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (Math.abs(dx) > 40) {
                pickSlide((active + (dx < 0 ? 1 : SLIDES.length - 1)) % SLIDES.length);
              }
            }}
          >
            {/* Visual preview window */}
            <div className="relative h-[168px] overflow-hidden rounded-2xl border border-line/80 bg-bg/80 p-3.5">
              {active === 0 && <PreviewWorkout />}
              {active === 1 && <PreviewRings />}
              {active === 2 && <PreviewBody />}
              {active === 3 && <PreviewNutrition />}
            </div>

            {/* Slide caption */}
            <div key={active} className="animate-fade-in mt-3.5">
              <div className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                <Sparkles size={11} /> {slide.tag}
              </div>
              <h2 className="mt-1.5 text-base font-bold leading-snug">{slide.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">{slide.sub}</p>
            </div>

            {/* Interactive progress pills */}
            <div className="mt-3.5 flex items-center gap-1.5" role="tablist" aria-label="App highlights">
              {SLIDES.map((s, i) => (
                <button
                  key={s.tag}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  aria-label={`Show highlight ${i + 1}`}
                  onClick={() => pickSlide(i)}
                  className="group flex-1 py-1"
                >
                  <span className="block h-1.5 overflow-hidden rounded-full bg-card2">
                    <span
                      className={cx(
                        'block h-full rounded-full transition-all duration-300',
                        i === active ? 'w-full bg-accent' : i < active ? 'w-full bg-white/25' : 'w-0',
                      )}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* Bottom CTA */}
        <footer className="pb-4 pt-1">
          {error && (
            <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            onClick={go}
            disabled={busy}
            className="group relative flex w-full items-center justify-center gap-3 overflow-hidden rounded-2xl bg-accent px-5 py-4 text-base font-extrabold text-black shadow-[0_0_32px_rgba(198,244,50,0.32)] transition active:scale-[0.98] disabled:opacity-60"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-sm">
              <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden>
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
            </span>
            <span>{busy ? 'Connecting to Google…' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEmailErr(null);
              setEmailMsg(null);
              setAuthMode('signin');
              setEmailOpen(true);
            }}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-card/90 px-5 py-3.5 text-sm font-semibold text-white active:bg-card2"
          >
            <Mail size={17} className="text-accent" />
            Continue with Email
          </button>

          <InstallLoginButton />

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1"><Lock size={11} className="text-accent" /> Private sync</span>
            <span className="inline-flex items-center gap-1"><WifiOff size={11} className="text-accent" /> Works offline in gym</span>
            <span>⚡ 60-sec setup</span>
          </div>
        </footer>
      </div>

      <Sheet
        open={emailOpen}
        onClose={() => setEmailOpen(false)}
        title={authMode === 'signup' ? 'Create account' : authMode === 'reset' ? 'Reset password' : 'Sign in with Email'}
      >
        {authMode !== 'reset' && (
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-card2 p-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => { setAuthMode('signin'); setEmailErr(null); setEmailMsg(null); }}
              className={cx('rounded-lg py-2 transition', authMode === 'signin' ? 'bg-card text-white' : 'text-muted')}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('signup'); setEmailErr(null); setEmailMsg(null); }}
              className={cx('rounded-lg py-2 transition', authMode === 'signup' ? 'bg-card text-white' : 'text-muted')}
            >
              Create account
            </button>
          </div>
        )}

        <form onSubmit={submitEmail} className="space-y-3">
          {authMode === 'signup' && (
            <div>
              <div className="mb-1 text-xs text-muted">First name (optional)</div>
              <input className="input" placeholder="e.g. Sam" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
            </div>
          )}
          <div>
            <div className="mb-1 text-xs text-muted">Email</div>
            <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          {authMode !== 'reset' && (
            <div>
              <div className="mb-1 text-xs text-muted">Password</div>
              <input
                className="input"
                type="password"
                placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                required
              />
            </div>
          )}

          {emailErr && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{emailErr}</div>}
          {emailMsg && <div className="rounded-xl border border-accent/40 bg-accent-dim p-3 text-xs text-white/95">✉️ {emailMsg}</div>}

          <Button type="submit" size="lg" className="w-full" disabled={emailBusy}>
            {emailBusy
              ? 'Please wait…'
              : authMode === 'signup'
                ? 'Create account'
                : authMode === 'reset'
                  ? 'Send reset link'
                  : 'Sign in'}
          </Button>

          <div className="pt-1 text-center">
            {authMode === 'signin' ? (
              <button
                type="button"
                onClick={() => { setAuthMode('reset'); setEmailErr(null); setEmailMsg(null); }}
                className="text-xs text-muted underline"
              >
                Forgot password?
              </button>
            ) : authMode === 'reset' ? (
              <button
                type="button"
                onClick={() => { setAuthMode('signin'); setEmailErr(null); setEmailMsg(null); }}
                className="text-xs text-muted underline"
              >
                Back to sign in
              </button>
            ) : null}
          </div>
        </form>
      </Sheet>
    </div>
  );
}

/* ---------------- Animated Mini UI Previews ---------------- */

function PreviewWorkout() {
  return (
    <div className="animate-fade-in flex h-full flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-accent">Incline Dumbbell Press</div>
          <div className="text-[11px] text-muted">Last time: 30 kg × 8, 30 kg × 8</div>
        </div>
        <span className="animate-pop inline-flex items-center gap-1 rounded-full bg-yellow-400/15 px-2 py-0.5 text-[10px] font-bold text-yellow-300">
          <Trophy size={11} /> NEW PR!
        </span>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="grid grid-cols-[24px_1fr_1fr_30px] items-center gap-2 rounded-xl bg-card2/80 px-2.5 py-1.5">
          <span className="font-bold text-white">1</span>
          <span className="rounded-lg bg-bg/70 py-1 text-center font-semibold tabular-nums">30 kg</span>
          <span className="rounded-lg bg-bg/70 py-1 text-center font-semibold tabular-nums">9 reps</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-black">
            <Check size={15} strokeWidth={3} />
          </span>
        </div>
        <div className="grid grid-cols-[24px_1fr_1fr_30px] items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-2.5 py-1.5">
          <span className="font-bold text-accent">2</span>
          <span className="rounded-lg bg-bg/80 py-1 text-center font-bold tabular-nums text-accent">32.5 kg</span>
          <span className="rounded-lg bg-bg/80 py-1 text-center font-bold tabular-nums text-accent">8 reps</span>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-black shadow-[0_0_12px_rgba(198,244,50,0.5)]">
            <Check size={15} strokeWidth={3} />
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>💡 Overload target hit (+2.5 kg)</span>
        <span className="font-semibold text-accent">⏱ Rest 1:30</span>
      </div>
    </div>
  );
}

function PreviewRings() {
  return (
    <div className="animate-fade-in flex h-full items-center justify-around gap-2">
      <div className="flex flex-col items-center text-center">
        <MiniRing pct={1} label="3/3" sub="closed 🎉" glow />
        <div className="mt-1.5 text-xs font-semibold">🏋️ Workouts</div>
        <div className="mt-1 flex gap-0.5">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <span
              key={i}
              className={cx(
                'flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold',
                i === 0 || i === 2 || i === 4 ? 'bg-accent text-black' : 'bg-card2 text-muted',
              )}
            >
              {d}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center text-center">
        <MiniRing pct={6 / 7} label="6/7" sub="🔒 safe" />
        <div className="mt-1.5 text-xs font-semibold">🍽️ Food log</div>
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[10px] font-bold text-accent">
          <Flame size={11} /> 8-wk streak
        </span>
      </div>
    </div>
  );
}

function MiniRing({ pct, label, sub, glow }: { pct: number; label: string; sub: string; glow?: boolean }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[74px] w-[74px]">
      <svg viewBox="0 0 74 74" className={cx('h-full w-full -rotate-90', glow && 'drop-shadow-[0_0_8px_rgba(198,244,50,0.45)]')}>
        <circle cx="37" cy="37" r={r} fill="none" stroke="var(--color-card2)" strokeWidth="7" />
        <circle
          cx="37"
          cy="37"
          r={r}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-sm font-extrabold tabular-nums">{label}</span>
        <span className="mt-0.5 text-[9px] text-accent">{sub}</span>
      </div>
    </div>
  );
}

function PreviewBody() {
  return (
    <div className="animate-fade-in flex h-full flex-col justify-between">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[11px] text-muted">Smoothed weight trend</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums">72.4 <span className="text-xs font-normal text-muted">kg</span></span>
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">▼ 1.8 kg</span>
          </div>
        </div>
        <svg width="96" height="36" className="overflow-visible" aria-hidden>
          <polyline
            points="0,8 18,12 36,10 54,19 74,25 94,30"
            fill="none"
            stroke="rgb(125 211 252)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="94" cy="30" r="3.5" fill="rgb(186 230 253)" />
        </svg>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
        <div className="rounded-xl bg-card2/80 py-2">
          <div className="font-bold text-orange-300">1,480</div>
          <div className="text-[9px] text-muted">🔥 kcal/wk</div>
        </div>
        <div className="rounded-xl bg-card2/80 py-2">
          <div className="font-bold text-accent">+0.54 kg</div>
          <div className="text-[9px] text-muted">💪 muscle</div>
        </div>
        <div className="rounded-xl bg-card2/80 py-2">
          <div className="font-bold text-sky-300">−2.1 kg</div>
          <div className="text-[9px] text-muted">📉 fat lost</div>
        </div>
      </div>

      <div className="rounded-lg border border-orange-400/25 bg-orange-500/10 px-2.5 py-1 text-[10px] text-orange-200">
        Coaching: <b>Low protein</b> held back ~0.12 kg → aim for 130g/day
      </div>
    </div>
  );
}

function PreviewNutrition() {
  return (
    <div className="animate-fade-in flex h-full flex-col justify-between">
      <div className="flex items-center gap-3.5">
        <MiniRing pct={0.72} label="610" sub="kcal left" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="flex justify-between text-xs">
              <span className="font-semibold">Protein</span>
              <span className="tabular-nums text-accent"><b>124</b> / 140g</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-card2">
              <div className="h-full w-[88%] rounded-full bg-accent" />
            </div>
          </div>
          <div className="flex gap-2.5 text-[10px] text-muted tabular-nums">
            <span><i className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />Carbs 165g</span>
            <span><i className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />Fat 52g</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-card2/80 px-3 py-2 text-[11px]">
        <span className="text-white/90">⚡ <b>Adaptive TDEE:</b> 2,340 kcal/day</span>
        <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">Barcode · AI</span>
      </div>
    </div>
  );
}
