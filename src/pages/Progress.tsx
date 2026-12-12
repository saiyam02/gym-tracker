import { ChevronRight, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { Consistency } from '../components/Consistency';
import { ShareProgressSheet } from '../components/ShareProgressSheet';
import { Card, Empty, Header, Page, SectionTitle, Stat, cx } from '../components/ui';
import { fmtDuration, fmtVolume, round, volumeComparison, weekStart, weekStats, workoutVolume } from '../lib/stats';
import { useStats } from '../lib/useStats';

export default function Progress() {
  const nav = useNavigate();
  const loc = useLocation();
  const stats = useStats();
  const { workouts, prsByWorkout, streak, badges, settings, foodDays, pausedDays } = stats;
  const [shareOpen, setShareOpen] = useState(false);
  const unit = settings.unit;

  useEffect(() => {
    if (loc.hash === '#badges') setTimeout(() => document.getElementById('badges')?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [loc.hash]);

  const totalVolume = workouts.reduce((a, w) => a + workoutVolume(w), 0);
  const totalPRs = [...prsByWorkout.values()].reduce((a, p) => a + p.length, 0);
  const totalMinutes = workouts.reduce((a, w) => a + (new Date(w.finished_at).getTime() - new Date(w.started_at).getTime()) / 60000, 0);

  // last 8 weeks
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const s = weekStart(new Date());
    s.setDate(s.getDate() - (7 - i) * 7);
    const st = weekStats(workouts, s, prsByWorkout);
    return { label: s.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), workouts: st.workouts, volume: round(unit === 'kg' ? st.volume : st.volume * 2.20462) };
  });

  const earned = badges.filter((b) => b.earned);
  const locked = badges.filter((b) => !b.earned);

  return (
    <Page>
      <Header
        title="Progress"
        right={
          <button
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/12 px-3 py-1.5 text-xs font-bold text-accent active:scale-95"
          >
            <Share2 size={14} /> Share
          </button>
        }
      />
      {workouts.length === 0 ? (
        <Empty emoji="📈" title="Your progress will show up here">Finish your first workout to start building your stats.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Workouts" value={workouts.length} />
            <Stat label="🔥 Week streak" value={streak.streak} sub={`Best: ${streak.best} weeks`} />
            <Stat label="Total volume" value={fmtVolume(totalVolume, unit)} />
            <Stat label="🏆 PRs set" value={totalPRs} />
            <Stat label="Time trained" value={fmtDuration(totalMinutes * 60)} />
            <Stat label="Avg / workout" value={`${Math.round(totalMinutes / workouts.length)} min`} />
          </div>
          <Card className="mt-2 text-center text-sm">{volumeComparison(totalVolume)}</Card>

          <SectionTitle>Consistency</SectionTitle>
          <Card><Consistency workouts={workouts} foodDays={foodDays} workoutGoal={settings.weekly_goal} weeks={8} pausedDays={pausedDays} /></Card>

          <SectionTitle>Workouts per week</SectionTitle>
          <Card className="px-1 pb-1 pt-3">
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeks} margin={{ left: 4, right: 4, top: 4, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: '#8b8b96', fontSize: 10 }} tickLine={false} axisLine={false} interval={1} />
                  <Tooltip cursor={{ fill: '#ffffff08' }} contentStyle={{ background: '#1d1d22', border: '1px solid #2a2a31', borderRadius: 12 }} />
                  <Bar dataKey="workouts" name="Workouts" fill="#c6f432" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <SectionTitle>Weekly volume ({unit})</SectionTitle>
          <Card className="px-1 pb-1 pt-3">
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeks} margin={{ left: 4, right: 4, top: 4, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fill: '#8b8b96', fontSize: 10 }} tickLine={false} axisLine={false} interval={1} />
                  <Tooltip cursor={{ fill: '#ffffff08' }} contentStyle={{ background: '#1d1d22', border: '1px solid #2a2a31', borderRadius: 12 }} />
                  <Bar dataKey="volume" name="Volume" fill="#8b8b96" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}

      <div id="badges" />
      <SectionTitle>Badges · {earned.length}/{badges.length}</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        {[...earned, ...locked].map((b) => (
          <div key={b.id} className={cx('rounded-2xl border p-3 text-center', b.earned ? 'border-accent/40 bg-accent-dim' : 'border-line bg-card')}>
            <div className={cx('text-3xl', !b.earned && 'opacity-30 grayscale')}>{b.emoji}</div>
            <div className="mt-1 text-xs font-semibold leading-tight">{b.name}</div>
            <div className="mt-0.5 text-[10px] leading-tight text-muted">{b.desc}</div>
            {!b.earned && b.progress && (
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-card2">
                <div className="h-full bg-accent" style={{ width: `${(b.progress.cur / b.progress.target) * 100}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      {workouts.length > 0 && (
        <Card className="mt-6 flex items-center gap-3" onClick={() => nav('/history')}>
          <div className="text-3xl">📅</div>
          <div className="flex-1">
            <div className="font-semibold">All past workouts</div>
            <div className="text-sm text-muted">Calendar, every exercise & set, filter by exercise</div>
          </div>
          <ChevronRight className="text-muted" />
        </Card>
      )}
      <Card className="mt-2 flex items-center gap-3" onClick={() => nav('/body')}>
        <div className="text-3xl">📏</div>
        <div className="flex-1">
          <div className="font-semibold">Body stats</div>
          <div className="text-sm text-muted">Calories, muscle & fat estimates, weight trend, photos</div>
        </div>
        <ChevronRight className="text-muted" />
      </Card>
      <ShareProgressSheet open={shareOpen} onClose={() => setShareOpen(false)} stats={stats} />
    </Page>
  );
}
