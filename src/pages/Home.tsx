import { ArrowRight, Lock, Play, Plus, Settings as Gear, Share2, Trophy } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Consistency } from '../components/Consistency';
import { BodySummaryCard } from '../components/BodySummaryCard';
import { GetStarted, type SetupItem } from '../components/GetStarted';
import { CheckinNudges, WeightJumpPrompt } from '../components/CheckinNudges';
import { MorningCheckinSheet, ProgressCheckinSheet, WeeklyCheckinSheet } from '../components/CheckinSheets';
import { ShareProgressSheet } from '../components/ShareProgressSheet';
import { InAppBrowserBanner, InstallAppCard } from '../components/InstallPrompt';
import { HealthStep, LifestyleStep, TargetStep } from '../components/ProfileSteps';
import { detectWeightJump, dueCheckins, type CheckinKind } from '../lib/checkins';
import type { SettingsRow } from '../types';
import { BadgesCard } from '../components/BadgesCard';
import { Button, Card, Page, SectionTitle, Sheet } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useActive, useRoutines } from '../lib/hooks';
import { dayKey, daysSince, fmtDuration, fmtPR, fmtVolume, PR_LABEL, weekStart, weekStats } from '../lib/stats';
import { defaultMealSlot, MEAL_SLOTS, sumMacros } from '../lib/nutrition';
import { CalorieRing } from '../components/CalorieRing';
import { useStats } from '../lib/useStats';
import { profileComplete } from '../lib/body';
import { startWorkout, WELCOME_BACK_DAYS } from '../lib/workout';

export default function Home() {
  const nav = useNavigate();
  const { session } = useAuth();
  const active = useActive();
  const stats = useStats();
  const { prsByWorkout, ex, calories, muscle, comp, targetsForDay, workoutKcalByDay } = stats;

  // TEMP dev-only: open http://localhost:5173/?newuser to preview Home as a brand-new user
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('newuser');
  const realRoutines = useRoutines() ?? [];
  const routines = preview ? [] : realRoutines;
  const workouts = preview ? [] : stats.workouts;
  const foodDays = preview ? [] : stats.foodDays;
  const settings: SettingsRow = preview
    ? { ...stats.settings, ethnicity: null, activity: null, diet_type: null, allergies: null, health_flags: null, target_weight_kg: null, target_date: null }
    : stats.settings;
  const rawBodyLogs = preview ? [] : stats.rawBodyLogs;
  const hasWeight = preview ? false : stats.hasWeight;
  const badges = preview
    ? stats.badges.map((b) => ({ ...b, earned: false, progress: b.progress ? { ...b.progress, cur: 0 } : undefined }))
    : stats.badges;
  const streak = preview ? { streak: 0, thisWeekCount: 0, best: 0 } : stats.streak;

  const todayKey = dayKey(new Date());
  const todayFood = sumMacros(foodDays.find((f) => f.id === todayKey)?.entries ?? []);
  const todayTargets = targetsForDay(todayKey);
  const todayGymKcal = preview ? 0 : Math.round(workoutKcalByDay.get(todayKey) ?? 0);
  const nextMeal = defaultMealSlot();
  const lastWeight = [...rawBodyLogs].reverse().find((l) => l.weight_kg != null)?.weight_kg ?? null;

  // sheets opened from the checklist / check-in cards
  const [sheet, setSheet] = useState<null | 'target' | 'lifestyle' | 'health' | 'share' | CheckinKind>(null);
  const close = () => setSheet(null);

  // "Finish setup" checklist: optional steps skipped during onboarding
  const [setupDismissed, setSetupDismissed] = useState(() => !preview && localStorage.getItem('onboard:hidden') === '1');
  const [setupCollapsed, setSetupCollapsed] = useState(() => !preview && localStorage.getItem('onboard:collapsed') === '1');
  const hasFood = foodDays.some((f) => f.entries.length > 0);
  const setupItems: SetupItem[] = [
    { key: 'target', label: 'Set a target weight', sub: '10 sec — see if you’re on track, at a safe pace', done: settings.target_weight_kg != null, onClick: () => setSheet('target') },
    { key: 'lifestyle', label: 'Diet, allergies & activity', sub: '20 sec — sharper calorie targets & food tips', done: !!(settings.activity && settings.diet_type && settings.ethnicity), onClick: () => setSheet('lifestyle') },
    { key: 'health', label: 'Health & safety check', sub: '15 sec — keeps targets safe for you', done: settings.health_flags != null, onClick: () => setSheet('health') },
    { key: 'workout', label: 'Complete your first workout', sub: 'Every weight you lift is remembered', done: workouts.length > 0, onClick: () => void start() },
    { key: 'baseline', label: 'Baseline measurements & photos', sub: 'Proof of progress later · unlocks fat-lost tracking', done: rawBodyLogs.some((l) => l.body_fat != null || l.photo_path), onClick: () => setSheet('monthly') },
    { key: 'food', label: 'Log your first meal', sub: 'Barcode scan, search or AI photo', done: hasFood, onClick: () => nav('/food', { state: { openAdd: nextMeal, returnTo: '/' } }) },
  ];
  const showSetup = !setupDismissed && setupItems.some((i) => !i.done);
  const hasPastWeeks = workouts.some((w) => new Date(w.started_at) < weekStart(new Date()));

  const toggleSetupCollapsed = () => {
    const next = !setupCollapsed;
    if (!preview) localStorage.setItem('onboard:collapsed', next ? '1' : '0');
    setSetupCollapsed(next);
  };
  const dismissSetup = () => {
    if (!preview) localStorage.setItem('onboard:hidden', '1');
    setSetupDismissed(true);
  };

  // check-ins due right now + automatic "big weight jump" prompt
  const due = preview ? [] : dueCheckins({ checkins: stats.checkins, bodyLogs: rawBodyLogs, workouts, settings });
  const jump = preview ? null : detectWeightJump(rawBodyLogs, stats.lifeEvents);

  const firstName = (session?.user.user_metadata?.full_name as string | undefined)?.split(' ')[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const lastDays = workouts[0] ? daysSince(workouts[0].started_at) : null;
  const goal = settings.weekly_goal;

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
        <div className="absolute right-0 top-2 flex items-center gap-1.5">
          <button onClick={() => setSheet('share')} className="rounded-full bg-card p-2 text-accent active:bg-card2" aria-label="Share progress"><Share2 size={19} /></button>
          <button onClick={() => nav('/settings')} className="rounded-full bg-card p-2 text-muted active:bg-card2" aria-label="Settings"><Gear size={20} /></button>
        </div>
        <div className="text-sm text-muted">{greet}{firstName ? `, ${firstName}` : ''} 👋</div>
        <h1 className="text-2xl font-bold tracking-tight">
          {streak.thisWeekCount >= goal ? 'Weekly goal smashed! 🎉' : lastDays === 0 ? 'Nice work today!' : 'Ready to lift?'}
        </h1>
      </div>

      <InAppBrowserBanner className="mt-3" />
      <InstallAppCard placement="home" />

      {lastDays != null && lastDays >= WELCOME_BACK_DAYS && (
        <Card className="mt-4 border-accent/40 bg-accent-dim">
          <div className="font-semibold">👋 Welcome back!</div>
          <div className="mt-1 text-sm text-white/80">
            It's been {lastDays} days. Your last weights are saved, and we'll pre-fill them at ~85% so you can ease back in safely.
          </div>
        </Card>
      )}

      {preview && (
        <div className="mt-3 rounded-xl border border-dashed border-amber-400/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          🧪 TEMP preview — Home as a brand-new user sees it. Remove <code>?newuser</code> from the URL to go back.
        </div>
      )}

      {jump && <WeightJumpPrompt jump={jump} settings={settings} />}

      <CheckinNudges due={due} onOpen={(k) => setSheet(k)} />

      {showSetup && (
        <GetStarted
          items={setupItems}
          collapsed={setupCollapsed}
          onToggleCollapse={toggleSetupCollapsed}
          onDismiss={dismissSetup}
        />
      )}

      {/* This week: workout + food rings (new users see an intro line explaining streaks) */}
      <Card className="mt-4"><Consistency workouts={workouts} foodDays={foodDays} workoutGoal={settings.weekly_goal} pausedDays={preview ? undefined : stats.pausedDays} /></Card>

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

      <SectionTitle right={<button onClick={() => nav('/food')} className="text-sm text-accent">Details</button>}>Nutrition today</SectionTitle>
      <Card onClick={() => nav('/food')} className="p-4">
        <div className="flex items-center gap-4">
          <CalorieRing
            pct={todayFood.kcal / Math.max(1, todayTargets.kcal)}
            remaining={todayTargets.kcal - todayFood.kcal}
            size={84}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">Protein</span>
              <span className="text-xs tabular-nums text-muted">
                <b className="text-accent">{Math.round(todayFood.protein)}</b> / {todayTargets.protein}g
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-card2">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, (todayFood.protein / Math.max(1, todayTargets.protein)) * 100)}%` }} />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-muted">
              <span><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400 align-middle" />Carbs {Math.round(todayFood.carbs)}g</span>
              <span><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 align-middle" />Fat {Math.round(todayFood.fat)}g</span>
              <span><span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />Fibre {Math.round(todayFood.fiber)}g</span>
            </div>
          </div>
        </div>
        {todayTargets.eatBack && todayGymKcal > 0 && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-orange-500/10 px-2.5 py-1.5 text-xs text-orange-300">
            🔥 <b>+{todayGymKcal.toLocaleString()} kcal</b> earned from today's workout
          </div>
        )}
        <Button
          variant={todayFood.kcal === 0 ? 'primary' : 'secondary'}
          className="mt-3 w-full"
          onClick={(e) => {
            e.stopPropagation();
            nav('/food', { state: { openAdd: nextMeal, returnTo: '/' } });
          }}
        >
          <Plus size={18} /> Log {MEAL_SLOTS.find((m) => m.key === nextMeal)?.label.split(' ')[0].toLowerCase()}
        </Button>
      </Card>

      <SectionTitle right={<button onClick={() => nav('/body')} className="text-sm text-accent">Body</button>}>Your body</SectionTitle>
      {profileComplete(settings) && hasWeight ? (
        <BodySummaryCard
          comp={comp}
          muscle={muscle}
          weekKcal={thisWeekKcal}
          bodyLogs={rawBodyLogs}
          settings={settings}
          onOpen={() => nav('/body')}
        />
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

      {hasPastWeeks && (thisWeek.workouts > 0 || lastWeek.workouts > 0) && (
        <>
          <SectionTitle>This week vs last week</SectionTitle>
          <Card className="grid grid-cols-3 gap-2 text-center">
            <Compare label="Workouts" cur={thisWeek.workouts} prev={lastWeek.workouts} fmt={(n) => String(n)} />
            <Compare label="Volume" cur={thisWeek.volume} prev={lastWeek.volume} fmt={(n) => fmtVolume(n, settings.unit)} />
            <Compare label="PRs" cur={thisWeek.prs} prev={lastWeek.prs} fmt={(n) => String(n)} />
          </Card>
          {thisWeek.minutes > 0 && <div className="mt-1 text-center text-xs text-muted">{fmtDuration(thisWeek.minutes * 60)} trained this week</div>}
        </>
      )}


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

      <SectionTitle right={<button onClick={() => nav('/progress#badges')} className="text-sm text-accent">See all</button>}>
        Badges · {earned}/{badges.length}
      </SectionTitle>
      <BadgesCard badges={badges} onOpen={() => nav('/progress#badges')} />
      <MorningCheckinSheet open={sheet === 'morning'} onClose={close} settings={settings} lastWeight={lastWeight} />
      <WeeklyCheckinSheet
        open={sheet === 'weekly'}
        onClose={close}
        settings={settings}
        workouts={workouts}
        trend={comp?.trend ?? []}
        foodDays={foodDays}
        rawBodyLogs={rawBodyLogs}
      />
      <ProgressCheckinSheet open={sheet === 'monthly'} onClose={close} settings={settings} rawBodyLogs={rawBodyLogs} preview={preview} />
      <Sheet open={sheet === 'target'} onClose={close} title="🎯 Target weight">
        {sheet === 'target' && <TargetStep compact settings={settings} currentKg={hasWeight ? stats.currentWeightKg : lastWeight} onDone={close} preview={preview} />}
      </Sheet>
      <Sheet open={sheet === 'lifestyle'} onClose={close} title="🥗 Diet, allergies & activity">
        {sheet === 'lifestyle' && <LifestyleStep compact settings={settings} onDone={close} preview={preview} />}
      </Sheet>
      <Sheet open={sheet === 'health'} onClose={close} title="🩺 Health & safety">
        {sheet === 'health' && <HealthStep compact settings={settings} onDone={close} preview={preview} />}
      </Sheet>
      <ShareProgressSheet open={sheet === 'share'} onClose={close} stats={stats} />
    </Page>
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
