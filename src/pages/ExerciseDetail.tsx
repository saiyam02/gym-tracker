import { AlertTriangle, CheckCircle2, ExternalLink, Link2, ShieldAlert, Sprout, Trash2, Trophy, PlayCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ExerciseDemo } from '../components/ExerciseDemo';
import { Button, Card, Header, Page, SectionTitle, Sheet, Stat } from '../components/ui';
import { toEmbedUrl, youtubeSearchUrl } from '../data/exercises';
import { deleteRow, saveRow } from '../lib/db';
import { TYPE_LABEL, fmtDistKm, fmtDistM, fmtHeight, fmtSpeed } from '../lib/exerciseFields';
import { useExercises, usePref, useSettings, useWorkouts } from '../lib/hooks';
import { bestsFor, e1rm, exerciseHistory, fmtDuration, fmtSession, fmtW, isWorking, round, toDisplay } from '../lib/stats';
import type { ExercisePrefRow } from '../types';

export default function ExerciseDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { get, loaded } = useExercises();
  const exercise = get(id);
  const info = exercise.info;
  const pref = usePref(id);
  const history = useWorkouts() ?? [];
  const { unit } = useSettings();
  const [videoOpen, setVideoOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [tab, setTab] = useState<'how' | 'stats'>('how');

  const sessions = useMemo(() => exerciseHistory(history, id), [history, id]);
  const bests = useMemo(() => bestsFor(history, id), [history, id]);
  const t = exercise.type;

  const chartMeta = useMemo(() => {
    if (t === 'weight') return { title: `Strength progress (${unit})`, name: 'Est. 1RM', hasTop: true };
    if (t === 'weight_time' || t === 'weight_distance') return { title: `Heaviest load (${unit})`, name: 'Weight', hasTop: false };
    if (t === 'bodyweight' || t === 'band_reps' || t === 'assisted') return { title: 'Best set reps', name: 'Reps', hasTop: false };
    if (t === 'jump_height') return { title: `Jump height (${unit === 'kg' ? 'cm' : 'in'})`, name: 'Height', hasTop: false };
    if (t === 'treadmill') return { title: `Top speed (${unit === 'kg' ? 'km/h' : 'mph'})`, name: 'Speed', hasTop: false };
    if (t === 'rowing') return { title: 'Distance rowed (m)', name: 'Distance', hasTop: false };
    if (t === 'cardio_distance') return { title: `Distance (${unit === 'kg' ? 'km' : 'mi'})`, name: 'Distance', hasTop: false };
    if (t === 'cardio_machine' || t === 'stairs') return { title: 'Duration (min)', name: 'Minutes', hasTop: false };
    return { title: 'Best time (sec)', name: 'Seconds', hasTop: false };
  }, [t, unit]);

  const chartData = useMemo(
    () =>
      [...sessions].reverse().map((s, i) => {
        const w = s.sets.filter(isWorking);
        let value = 0;
        if (t === 'weight') value = toDisplay(Math.max(0, ...w.map((x) => (x.weight && x.reps ? e1rm(x.weight, x.reps) : 0))), unit) ?? 0;
        else if (t === 'weight_time' || t === 'weight_distance') value = toDisplay(Math.max(0, ...w.map((x) => x.weight ?? 0)), unit) ?? 0;
        else if (t === 'bodyweight' || t === 'band_reps' || t === 'assisted') value = Math.max(0, ...w.map((x) => x.reps ?? 0));
        else if (t === 'jump_height') {
          const cm = Math.max(0, ...w.map((x) => x.height ?? 0));
          value = unit === 'kg' ? Math.round(cm) : Math.round(cm * 0.393701);
        } else if (t === 'treadmill') {
          const kmh = Math.max(0, ...w.map((x) => x.speed ?? 0));
          value = round(unit === 'kg' ? kmh : kmh * 0.621371, 1);
        } else if (t === 'rowing') {
          value = Math.round(Math.max(0, ...w.map((x) => x.distance ?? 0)));
        } else if (t === 'cardio_distance') {
          const km = Math.max(0, ...w.map((x) => (x.distance ?? 0) / 1000));
          value = round(unit === 'kg' ? km : km * 0.621371, 2);
        } else if (t === 'cardio_machine' || t === 'stairs') {
          value = round(Math.max(0, ...w.map((x) => (x.duration ?? 0) / 60)), 1);
        } else {
          value = Math.max(0, ...w.map((x) => x.duration ?? 0));
        }
        const top = t === 'weight' ? toDisplay(Math.max(0, ...w.map((x) => x.weight ?? 0)), unit) : null;
        return {
          i,
          date: new Date(s.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
          value,
          top,
        };
      }),
    [sessions, t, unit],
  );

  const embed = pref?.video_url ? toEmbedUrl(pref.video_url) : null;

  if (!loaded) return null;

  return (
    <Page>
      <Header back title={exercise.name} sub={`${exercise.muscle}${exercise.equipment ? ` · ${exercise.equipment}` : ''} · ${TYPE_LABEL[t]}`} />

      {/* Demo images (start / end position) */}
      {info?.images && info.images.length > 0 && !embed && <div className="mb-3"><ExerciseDemo key={exercise.id} images={info.images} name={exercise.name} /></div>}

      {/* Video */}
      {embed ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-black">
          <iframe src={embed} title={`${exercise.name} video`} className="aspect-video w-full" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
      ) : pref?.video_url ? (
        <a href={pref.video_url} target="_blank" rel="noreferrer">
          <Card className="flex items-center gap-3"><ExternalLink /> <span className="flex-1">Open your saved video</span></Card>
        </a>
      ) : null}

      <div className="mt-3 flex gap-2">
        <a href={youtubeSearchUrl(exercise.name)} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-3 text-sm font-semibold text-white active:scale-[.98]">
          <PlayCircle size={18} /> {embed ? 'More on YouTube' : 'Search YouTube'} <ExternalLink size={13} className="opacity-80" />
        </a>
        <Button variant="secondary" onClick={() => setVideoOpen(true)} aria-label="Pin a YouTube video URL">
          <Link2 size={16} /> {pref?.video_url ? 'Edit pinned' : 'Pin video URL'}
        </Button>
      </div>
      {!pref?.video_url && (
        <p className="mt-2 rounded-xl border border-line/70 bg-card px-3 py-2 text-xs text-muted">
          💡 Found a great tutorial on YouTube? Tap <b className="text-white">Pin video URL</b> and paste the link — it will play right inside this page next time.
        </p>
      )}

      {/* Tabs */}
      <div className="mt-5 grid grid-cols-2 rounded-xl bg-card p-1">
        {(['how', 'stats'] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-lg py-2 text-sm font-semibold ${tab === k ? 'bg-card2 text-white' : 'text-muted'}`}>
            {k === 'how' ? 'How to do it' : `My stats${sessions.length ? ` (${sessions.length})` : ''}`}
          </button>
        ))}
      </div>

      {tab === 'how' && (
        info ? (
          <>
            {(info.level || info.mechanic || !info.detailed) && (
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                {info.level && <span className="rounded-full bg-card2 px-2.5 py-1 capitalize">{info.level === 'beginner' ? '🟢' : info.level === 'intermediate' ? '🟡' : '🔴'} {info.level}</span>}
                {info.mechanic && <span className="rounded-full bg-card2 px-2.5 py-1 capitalize">{info.mechanic}</span>}
                {info.category && info.category !== 'strength' && <span className="rounded-full bg-card2 px-2.5 py-1 capitalize">{info.category}</span>}
              </div>
            )}
            <SectionTitle>Muscles worked</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {info.primary.map((m) => <span key={m} className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-black">{m}</span>)}
              {info.secondary.map((m) => <span key={m} className="rounded-full border border-line bg-card px-3 py-1 text-sm text-muted">{m}</span>)}
            </div>

            <SectionTitle>Step by step</SectionTitle>
            <Card>
              <ol className="space-y-3">
                {info.steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-dim text-sm font-bold text-accent">{i + 1}</span>
                    <span className="text-[15px] leading-snug">{s}</span>
                  </li>
                ))}
              </ol>
            </Card>

            {info.cues.length > 0 && (
              <>
                <SectionTitle>Form cues</SectionTitle>
                <Card className="space-y-2">
                  {info.cues.map((c) => <div key={c} className="flex gap-2"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-accent" /> {c}</div>)}
                </Card>
              </>
            )}

            {info.mistakes.length > 0 && (
              <>
                <SectionTitle>Common mistakes</SectionTitle>
                <Card className="space-y-2">
                  {info.mistakes.map((c) => <div key={c} className="flex gap-2"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-orange-400" /> {c}</div>)}
                </Card>
              </>
            )}

            {info.safety.length > 0 && (
              <>
                <SectionTitle>Safety</SectionTitle>
                <Card className="space-y-2">
                  {info.safety.map((c) => <div key={c} className="flex gap-2"><ShieldAlert size={18} className="mt-0.5 shrink-0 text-sky-400" /> {c}</div>)}
                </Card>
              </>
            )}

            {!info.detailed && (
              <p className="mt-4 text-xs text-muted">Instructions & images: Free Exercise DB (public domain). Watch a form video above if unsure; start light and focus on control.</p>
            )}

            {info.beginner && (
              <>
                <SectionTitle>Easier variation</SectionTitle>
                <Card className="flex gap-2"><Sprout size={18} className="mt-0.5 shrink-0 text-accent" /> {info.beginner}</Card>
              </>
            )}
          </>
        ) : (
          <Card className="mt-4 text-sm text-muted">
            This is a custom exercise. Use <b>Watch form video</b> to find a tutorial, and save your favourite with <b>My video</b>.
            <Button variant="danger" size="sm" className="mt-3 w-full" onClick={() => setDelOpen(true)}><Trash2 size={16} /> Delete custom exercise</Button>
          </Card>
        )
      )}

      {tab === 'stats' && (
        sessions.length === 0 ? (
          <Card className="mt-4 text-center text-muted">No history yet. Do this exercise in a workout and your stats show up here.</Card>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {t === 'weight' && (
                <>
                  <Stat label="🏆 Heaviest" value={fmtW(bests.weight, unit)} sub={bests.dates.weight && new Date(bests.dates.weight).toLocaleDateString()} />
                  <Stat label="💥 Best est. 1RM" value={fmtW(bests.e1rm, unit)} sub={bests.dates.e1rm && new Date(bests.dates.e1rm).toLocaleDateString()} />
                </>
              )}
              {(t === 'bodyweight' || t === 'band_reps' || t === 'assisted') && (
                <Stat label="🏆 Most reps" value={bests.reps} sub={bests.dates.reps && new Date(bests.dates.reps).toLocaleDateString()} />
              )}
              {t === 'time' && <Stat label="🏆 Longest" value={fmtDuration(bests.duration)} sub={bests.dates.duration && new Date(bests.dates.duration).toLocaleDateString()} />}
              {t === 'weight_time' && (
                <>
                  <Stat label="🏆 Heaviest" value={fmtW(bests.weight, unit)} sub={bests.dates.weight && new Date(bests.dates.weight).toLocaleDateString()} />
                  <Stat label="⏱ Longest hold" value={fmtDuration(bests.duration)} sub={bests.dates.duration && new Date(bests.dates.duration).toLocaleDateString()} />
                </>
              )}
              {t === 'weight_distance' && (
                <>
                  <Stat label="🏆 Heaviest" value={fmtW(bests.weight, unit)} sub={bests.dates.weight && new Date(bests.dates.weight).toLocaleDateString()} />
                  <Stat label="📏 Farthest" value={fmtDistM(bests.distance, unit)} sub={bests.dates.distance && new Date(bests.dates.distance).toLocaleDateString()} />
                </>
              )}
              {t === 'jump_height' && (
                <>
                  <Stat label="🏆 Highest box" value={fmtHeight(bests.height, unit)} sub={bests.dates.height && new Date(bests.dates.height).toLocaleDateString()} />
                  <Stat label="💥 Most reps" value={bests.reps} sub={bests.dates.reps && new Date(bests.dates.reps).toLocaleDateString()} />
                </>
              )}
              {t === 'treadmill' && (
                <>
                  <Stat label="⚡ Fastest speed" value={bests.speed ? fmtSpeed(bests.speed, unit) : '–'} sub={bests.dates.speed && new Date(bests.dates.speed).toLocaleDateString()} />
                  <Stat label="⏱ Longest run" value={fmtDuration(bests.duration)} sub={bests.dates.duration && new Date(bests.dates.duration).toLocaleDateString()} />
                </>
              )}
              {(t === 'cardio_machine' || t === 'rowing' || t === 'cardio_distance') && (
                <>
                  <Stat label="📏 Farthest" value={bests.distance ? (t === 'rowing' ? `${Math.round(bests.distance)} m` : fmtDistKm(bests.distance, unit)) : '–'} sub={bests.dates.distance && new Date(bests.dates.distance).toLocaleDateString()} />
                  <Stat label="⏱ Longest" value={fmtDuration(bests.duration)} sub={bests.dates.duration && new Date(bests.dates.duration).toLocaleDateString()} />
                </>
              )}
              {(t === 'stairs' || t === 'jump_rope') && (
                <>
                  <Stat label={t === 'stairs' ? '🏢 Most floors' : '⚡ Most jumps'} value={bests.reps || '–'} sub={bests.dates.reps && new Date(bests.dates.reps).toLocaleDateString()} />
                  <Stat label="⏱ Longest" value={fmtDuration(bests.duration)} sub={bests.dates.duration && new Date(bests.dates.duration).toLocaleDateString()} />
                </>
              )}
              <Stat label="Sessions" value={sessions.length} />
              <Stat label="Last time" value={<span className="text-base">{fmtSession(sessions[0], unit, t)}</span>} sub={new Date(sessions[0].date).toLocaleDateString()} />
            </div>

            {chartData.length > 1 && (
              <>
                <SectionTitle>{chartMeta.title}</SectionTitle>
                <Card className="px-1 pb-2 pt-4">
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ left: -18, right: 12, top: 4, bottom: 0 }}>
                        <CartesianGrid stroke="#2a2a31" vertical={false} />
                        <XAxis dataKey="i" type="number" domain={[0, "dataMax"]} allowDecimals={false} tickFormatter={(i: number) => chartData[i]?.date ?? ""} tick={{ fill: '#8b8b96', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={20} />
                        <YAxis tick={{ fill: '#8b8b96', fontSize: 11 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                        <Tooltip labelFormatter={(i) => chartData[Number(i)]?.date ?? ''} contentStyle={{ background: '#1d1d22', border: '1px solid #2a2a31', borderRadius: 12 }} labelStyle={{ color: '#8b8b96' }} />
                        <Line isAnimationActive={false} type="monotone" dataKey="value" name={chartMeta.name} stroke="#c6f432" strokeWidth={3} dot={{ r: 3, fill: '#c6f432' }} />
                        {chartMeta.hasTop && <Line isAnimationActive={false} type="monotone" dataKey="top" name="Top weight" stroke="#8b8b96" strokeWidth={2} strokeDasharray="4 4" dot={false} />}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  {chartMeta.hasTop && <div className="px-3 text-[11px] text-muted">Solid = estimated 1-rep max · Dashed = heaviest weight used</div>}
                </Card>
              </>
            )}

            <SectionTitle>History</SectionTitle>
            <Card className="divide-y divide-line p-0">
              {sessions.map((s) => {
                const isPR = t === 'weight' && bests.dates.weight === s.date;
                return (
                  <button key={s.workoutId} onClick={() => nav(`/history/${s.workoutId}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <div className="w-14 shrink-0 text-xs text-muted">{new Date(s.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</div>
                    <div className="min-w-0 flex-1 truncate text-sm">{fmtSession(s, unit, t)}</div>
                    {isPR && <Trophy size={16} className="text-yellow-400" />}
                  </button>
                );
              })}
            </Card>
          </>
        )
      )}

      <VideoSheet key={pref?.updated_at ?? "none"} open={videoOpen} onClose={() => setVideoOpen(false)} exerciseId={id} current={pref ?? null} />

      <Sheet open={delOpen} onClose={() => setDelOpen(false)} title="Delete exercise?">
        <p className="text-muted">It will be removed from the library. Your past workouts keep their history.</p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setDelOpen(false)}>Cancel</Button>
          <Button variant="danger" className="flex-1" onClick={async () => { await deleteRow('custom_exercises', id); nav(-1); }}>Delete</Button>
        </div>
      </Sheet>
    </Page>
  );
}

function VideoSheet({ open, onClose, exerciseId, current }: { open: boolean; onClose: () => void; exerciseId: string; current: ExercisePrefRow | null }) {
  const [url, setUrl] = useState(current?.video_url ?? '');
  const valid = !url.trim() || /^https?:\/\//.test(url.trim());
  const save = async (value: string | null) => {
    await saveRow<ExercisePrefRow>('exercise_prefs', { id: exerciseId, video_url: value, notes: current?.notes ?? null });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Pin a form video">
      <p className="mb-3 text-sm text-muted">Paste any YouTube link (video, Shorts or youtu.be) to embed it directly on this exercise page. Other links (e.g. Instagram) open in a new tab.</p>
      <input className="input" placeholder="https://youtube.com/watch?v=..." value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" />
      {url && toEmbedUrl(url) && <div className="mt-2 text-xs text-accent">✓ YouTube link detected — will play inline</div>}
      <div className="mt-4 flex gap-2">
        {current?.video_url && <Button variant="danger" onClick={() => save(null)}>Remove</Button>}
        <Button className="flex-1" disabled={!url.trim() || !valid} onClick={() => save(url.trim())}>Save video</Button>
      </div>
    </Sheet>
  );
}
