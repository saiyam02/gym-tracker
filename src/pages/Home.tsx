import { ArrowRight, ChevronRight, Flame, Lock, Play, Plus, Settings as Gear, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Heatmap } from '../components/Heatmap';
import { Button, Card, Page, SectionTitle } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useActive, useRoutines } from '../lib/hooks';
import { dayKey, daysSince, fmtDuration, fmtPR, fmtVolume, PR_LABEL, weekStart, weekStats } from '../lib/stats';
import { sumMacros } from '../lib/nutrition';
import { useStats } from '../lib/useStats';
import { profileComplete } from '../lib/body';
import { round, toDisplay } from '../lib/stats';
import { startWorkout, WELCOME_BACK_DAYS } from '../lib/workout';

export default function Home() {
  const nav = useNavigate();
  const { session } = useAuth();
  const active = useActive();
  const routines = useRoutines() ?? [];
  const { workouts, prsByWorkout, streak, settings, ex, badges, calories, muscle, comp, hasWeight, foodDays, targetsForDay } = useStats();
  const todayKey = dayKey(new Date());
  const todayFood = sumMacros(foodDays.find((f) => f.id === todayKey)?.entries ?? []);
  const todayTargets = targetsForDay(todayKey);

  const firstName = (session?.user.user_metadata?.full_name as string | undefined)?.split(' ')[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const lastDays = workouts[0] ? daysSince(workouts[0].started_at) : null;
  const goal = settings.weekly_goal;
  const pct = Math.min(1, streak.thisWeekCount / goal);

  const thisWeek = weekStats(workouts, weekStart(new Date()), prsByWorkout);
  const lw = weekStart(new Date());
  lw.setDate(lw.getDate() - 7);
  const lastWeek = weekStats(workouts, lw, prsByWorkout);

  const thisWeekKcal = workouts
    .filter((w) => new Date(w.started_at) >= weekStart(new Date()))
    .reduce((a, w) => a + (calories.get(w.id)?.mid ?? 0), 0);

  const recentPRs = workouts
    .flatMap((w) => (prsByWorkout.get(w.id) ?? []).map((p) => ({ ...p, date: w.started_at })))
    .slice(0, 4);
  const earned = badges.filter((b) => b.earned).length;

  const start = async (routineId?: string) => {
    if (!active) await startWorkout({ routine: routines.find((r) => r.id === routineId), history: workouts });
    nav('/workout');
  };

  return (
    <Page>
      <div className="relative pt-2">
        <button onClick={() => nav('/settings')} className="absolute right-0 top-2 rounded-full bg-card p-2 text-muted active:bg-card2" aria-label="Settings"><Gear size={20} /></button>
        <div className="text-sm text-muted">{greet}{firstName ? `, ${firstName}` : ''} 👋</div>
        <h1 className="text-2xl font-bold tracking-tight">
          {streak.thisWeekCount >= goal ? 'Weekly goal smashed! 🎉' : lastDays === 0 ? 'Nice work today!' : 'Ready to lift?'}
        </h1>
      </div>

      {lastDays != null && lastDays >= WELCOME_BACK_DAYS && (
        <Card className="mt-4 border-accent/40 bg-accent-dim">
          <div className="font-semibold">👋 Welcome back!</div>
          <div className="mt-1 text-sm text-white/80">
            It's been {lastDays} days. Your last weights are saved, and we'll pre-fill them at ~85% so you can ease back in safely.
          </div>
        </Card>
      )}

      {/* Weekly goal + streak */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Card className="flex items-center gap-3">
          <Ring pct={pct} label={`${streak.thisWeekCount}/${goal}`} />
          <div>
            <div className="text-xs text-muted">This week</div>
            <div className="font-semibold leading-tight">{streak.thisWeekCount >= goal ? 'Goal hit ✅' : `${goal - streak.thisWeekCount} to go`}</div>
          </div>
        </Card>
        <Card className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-500/15">
            <Flame className="text-orange-400" size={28} />
          </div>
          <div>
            <div className="text-xs text-muted">Week streak</div>
            <div className="text-2xl font-bold leading-tight">{streak.streak}</div>
            <div className="text-[11px] text-muted">Best {streak.best}</div>
          </div>
        </Card>
      </div>

      <Button size="lg" className="mt-4 w-full" onClick={() => start()}>
        {active ? <><Play size={20} /> Continue workout</> : <><Plus size={20} /> Start empty workout</>}
      </Button>

      {routines.length > 0 && !active && (
        <>
          <SectionTitle right={<button onClick={() => nav('/routines')} className="text-sm text-accent">All</button>}>Quick start</SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {routines.slice(0, 8).map((r) => (
              <button key={r.id} onClick={() => start(r.id)} className="w-40 shrink-0 rounded-2xl border border-line bg-card p-3 text-left active:bg-card2">
                <div className="truncate font-semibold">{r.name}</div>
                <div className="mt-0.5 truncate text-xs text-muted">{r.exercises.map((e) => ex.get(e.exerciseId).name).join(', ') || 'No exercises'}</div>
                <div className="mt-3 flex items-center gap-1 text-sm text-accent"><Play size={14} /> Start</div>
              </button>
            ))}
          </div>
        </>
      )}

      <SectionTitle right={<button onClick={() => nav('/food')} className="text-sm text-accent">Log food</button>}>Nutrition today</SectionTitle>
      <Card onClick={() => nav('/food')} className="flex items-center gap-3">
        <div className="flex-1">
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-bold tabular-nums">{todayFood.kcal.toLocaleString()} <span className="text-xs font-normal text-muted">/ {todayTargets.kcal.toLocaleString()} kcal</span></span>
            <span className="text-xs font-semibold text-accent tabular-nums">{Math.round(todayFood.protein)} / {todayTargets.protein}g protein</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-card2">
            <div className="h-full bg-accent transition-all" style={{ width: `${Math.min(100, (todayFood.kcal / Math.max(1, todayTargets.kcal)) * 100)}%` }} />
          </div>
        </div>
        <ChevronRight className="shrink-0 text-muted" />
      </Card>

      <SectionTitle right={<button onClick={() => nav('/body')} className="text-sm text-accent">Body</button>}>Your body</SectionTitle>
      {profileComplete(settings) && hasWeight ? (
        <Card onClick={() => nav('/body')} className="grid grid-cols-3 gap-2 text-center">
          <div><div className="text-xs text-muted">🔥 This week</div><div className="text-lg font-bold">{Math.round(thisWeekKcal).toLocaleString()}</div><div className="text-[11px] text-muted">kcal burned</div></div>
          <div><div className="text-xs text-muted">💪 Muscle</div><div className="text-lg font-bold">+{round(toDisplay(muscle.total, settings.unit)!, 2)}</div><div className="text-[11px] text-muted">{settings.unit} (est.)</div></div>
          <div><div className="text-xs text-muted">📉 Fat</div><div className={`text-lg font-bold ${comp && comp.fatLost > 0 ? 'text-accent' : ''}`}>{comp ? `${comp.fatLost >= 0 ? '−' : '+'}${round(toDisplay(Math.abs(comp.fatLost), settings.unit)!, 1)}` : '—'}</div><div className="text-[11px] text-muted">{settings.unit} (est.)</div></div>
        </Card>
      ) : (
        <Card className="border-accent/40 bg-gradient-to-br from-accent/12 via-card to-card">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-base font-bold">
                {profileComplete(settings) ? 'See your real body progress' : 'Unlock your body stats'}
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {profileComplete(settings)
                  ? 'Add your current weight once to start tracking calories burned, muscle gained & fat lost.'
                  : 'Takes 30 seconds — unlocks accurate workout calories, muscle & fat estimates.'}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
              {profileComplete(settings) ? '10 sec' : '30 sec'}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-line/70 bg-bg/60 p-2.5 text-center">
            <div>
              <div className="text-[11px] text-muted">🔥 Burned</div>
              <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-muted/80"><Lock size={11} /> kcal</div>
            </div>
            <div>
              <div className="text-[11px] text-muted">💪 Muscle</div>
              <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-muted/80"><Lock size={11} /> {settings.unit}</div>
            </div>
            <div>
              <div className="text-[11px] text-muted">📉 Fat lost</div>
              <div className="mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-muted/80"><Lock size={11} /> {settings.unit}</div>
            </div>
          </div>

          <Button className="mt-3 w-full" onClick={() => nav('/body')}>
            {profileComplete(settings) ? 'Log my weight' : 'Set up body profile'} <ArrowRight size={16} />
          </Button>
        </Card>
      )}

      <SectionTitle>This week vs last week</SectionTitle>
      <Card className="grid grid-cols-3 gap-2 text-center">
        <Compare label="Workouts" cur={thisWeek.workouts} prev={lastWeek.workouts} fmt={(n) => String(n)} />
        <Compare label="Volume" cur={thisWeek.volume} prev={lastWeek.volume} fmt={(n) => fmtVolume(n, settings.unit)} />
        <Compare label="PRs" cur={thisWeek.prs} prev={lastWeek.prs} fmt={(n) => String(n)} />
      </Card>
      {thisWeek.minutes > 0 && <div className="mt-1 text-center text-xs text-muted">{fmtDuration(thisWeek.minutes * 60)} trained this week</div>}

      <SectionTitle right={<button onClick={() => nav('/progress')} className="text-sm text-accent">Details</button>}>Consistency</SectionTitle>
      <Card><Heatmap workouts={workouts} /></Card>

      {recentPRs.length > 0 && (
        <>
          <SectionTitle>Recent PRs</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {recentPRs.map((p, i) => (
              <button key={i} onClick={() => nav(`/exercises/${p.exerciseId}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <Trophy size={18} className="text-yellow-400" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{ex.get(p.exerciseId).name}</div>
                  <div className="text-xs text-muted">{PR_LABEL[p.kind]} · {new Date(p.date).toLocaleDateString()}</div>
                </div>
                <div className="font-semibold">{fmtPR(p.kind, p.value, settings.unit, ex.get(p.exerciseId).type)}</div>
              </button>
            ))}
          </Card>
        </>
      )}

      <Card className="mt-4 flex items-center gap-3" onClick={() => nav('/progress#badges')}>
        <div className="text-3xl">🎖️</div>
        <div className="flex-1">
          <div className="font-semibold">Badges</div>
          <div className="text-sm text-muted">{earned} of {badges.length} earned</div>
        </div>
        <ChevronRight className="text-muted" />
      </Card>

      {workouts.length === 0 && (
        <Card className="mt-4">
          <div className="font-semibold">🌱 Day 1 starts now</div>
          <div className="mt-1 text-sm text-muted">
            Tap <b>Start empty workout</b>, add any exercises and log your sets. Every weight you lift is saved, so you'll never forget it again.
          </div>
        </Card>
      )}
    </Page>
  );
}

function Ring({ pct, label }: { pct: number; label: string }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-14 w-14">
      <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-card2)" strokeWidth="6" />
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-accent)" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-bold">{label}</div>
    </div>
  );
}

function Compare({ label, cur, prev, fmt }: { label: string; cur: number; prev: number; fmt: (n: number) => string }) {
  const diff = cur - prev;
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-bold">{fmt(cur)}</div>
      <div className={`text-[11px] ${diff > 0 ? 'text-accent' : diff < 0 ? 'text-red-400' : 'text-muted'}`}>
        {diff === 0 ? '= last week' : `${diff > 0 ? '▲' : '▼'} ${fmt(Math.abs(diff))}`}
      </div>
    </div>
  );
}
