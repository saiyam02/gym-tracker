import { Cloud, CloudOff, Download, LogOut, RefreshCw, Upload } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Stepper } from '../components/Stepper';
import { InstallAppCard } from '../components/InstallPrompt';
import { Button, Card, Chip, Header, Page, SectionTitle } from '../components/ui';
import { useAuth } from '../lib/auth';
import { saveRow } from '../lib/db';
import { useSettings } from '../lib/hooks';
import { cloudEnabled } from '../lib/supabase';
import { NUDGE_KEYS, nudgeEnabled, weeklyDay, type CheckinKind } from '../lib/checkins';
import { getSyncState, scheduleSync, subscribeSync, syncNow } from '../lib/sync';
import { exportData, importData } from '../lib/workout';
import type { SettingsRow } from '../types';

export default function Settings() {
  const settings = useSettings();
  const { session, signOut } = useAuth();
  const sync = useSyncExternalStore(subscribeSync, getSyncState);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const update = (patch: Partial<SettingsRow>) => saveRow<SettingsRow>('settings', { ...settings, ...patch, id: 'settings' });

  const doExport = async () => {
    const data = await exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gym-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const doImport = async (f: File) => {
    try {
      await importData(JSON.parse(await f.text()));
      scheduleSync(0);
      setMsg('✅ Backup imported');
    } catch (e) {
      setMsg(`❌ ${(e as Error).message}`);
    }
  };

  const user = session?.user;
  const syncLabel = {
    idle: sync.lastSyncedAt ? `Synced ${new Date(sync.lastSyncedAt).toLocaleTimeString()}` : 'Ready',
    syncing: 'Syncing…',
    offline: 'Offline — will sync when back online',
    error: 'Sync error — will retry',
    disabled: 'Local only',
  }[sync.state];

  return (
    <Page>
      <Header title="Settings" />

      <SectionTitle>Account</SectionTitle>
      <Card>
        {cloudEnabled && user ? (
          <div className="flex items-center gap-3">
            {user.user_metadata?.avatar_url ? (
              <img src={user.user_metadata.avatar_url as string} alt="" className="h-11 w-11 rounded-full" referrerPolicy="no-referrer" />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-card2">👤</div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{(user.user_metadata?.full_name as string) ?? 'Signed in'}</div>
              <div className="truncate text-sm text-muted">{user.email}</div>
            </div>
          </div>
        ) : (
          <div className="flex gap-3 text-sm">
            <CloudOff className="shrink-0 text-muted" />
            <div className="text-muted">
              Cloud sync isn't configured yet, so data is saved only on this device. Add your Supabase keys to <code>.env</code> to enable Google sign-in and backup.
            </div>
          </div>
        )}
        {cloudEnabled && user && (
          <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm">
            <Cloud size={16} className={sync.state === 'error' ? 'text-red-400' : 'text-accent'} />
            <span className="flex-1 text-muted">{syncLabel}</span>
            <Button variant="ghost" size="sm" onClick={() => syncNow()}><RefreshCw size={14} className={sync.state === 'syncing' ? 'animate-spin' : ''} /> Sync</Button>
          </div>
        )}
      </Card>

      <SectionTitle>Training</SectionTitle>
      <Card className="space-y-5">
        <div>
          <div className="mb-2 text-sm text-muted">Weight unit</div>
          <div className="flex gap-2">
            <Chip active={settings.unit === 'kg'} onClick={() => update({ unit: 'kg' })}>Kilograms (kg)</Chip>
            <Chip active={settings.unit === 'lb'} onClick={() => update({ unit: 'lb' })}>Pounds (lb)</Chip>
          </div>
        </div>
        <div>
          <div className="mb-2 text-sm text-muted">Weekly goal (workouts per week)</div>
          <div className="flex gap-2">
            {[2, 3, 4, 5, 6].map((n) => <Chip key={n} active={settings.weekly_goal === n} onClick={() => update({ weekly_goal: n })}>{n}×</Chip>)}
          </div>
          <div className="mt-1.5 text-xs text-muted">Your streak counts weeks where you hit this goal. Missing a day never breaks it.</div>
        </div>
        <div>
          <div className="mb-2 text-sm text-muted">Default rest timer (seconds)</div>
          <div className="w-44">
            <Stepper value={settings.rest_seconds} step={15} min={15} decimals={false} onChange={(v) => v && update({ rest_seconds: v })} />
          </div>
        </div>
      </Card>

      <SectionTitle>Check-ins</SectionTitle>
      <CheckinPrefs />

      <SectionTitle>Install app</SectionTitle>
      <InstallAppCard placement="settings" />

      <SectionTitle>Backup</SectionTitle>
      <Card className="space-y-2">
        <Button variant="secondary" className="w-full" onClick={doExport}><Download size={18} /> Export backup (JSON)</Button>
        <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}><Upload size={18} /> Import backup</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        {msg && <div className="text-center text-sm">{msg}</div>}
      </Card>

      {cloudEnabled && user && (
        <Button variant="danger" className="mt-6 w-full" onClick={signOut}><LogOut size={18} /> Sign out</Button>
      )}

      <div className="mt-6 text-center text-xs text-muted">
        Korsen v1 · Offline-first fitness &amp; nutrition tracker
      </div>
    </Page>
  );
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** In-app check-in nudges (stored on this device). */
function CheckinPrefs() {
  const [, force] = useState(0);
  const toggle = (k: CheckinKind) => {
    localStorage.setItem(NUDGE_KEYS[k], nudgeEnabled(k) ? '0' : '1');
    force((n) => n + 1);
  };
  const setDay = (d: number) => {
    localStorage.setItem('checkin:weeklyDay', String(d));
    force((n) => n + 1);
  };
  const rows: [CheckinKind, string, string][] = [
    ['morning', '☀️ Morning check-in', 'Weight, sleep & energy · before noon'],
    ['weekly', '📏 Weekly check-in', 'Waist, steps & your week'],
    ['monthly', '📸 Monthly progress', 'Full measurements + photos every 4 weeks'],
  ];
  return (
    <Card className="space-y-3">
      {rows.map(([k, title, sub]) => (
        <button key={k} type="button" onClick={() => toggle(k)} className="flex w-full items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block text-xs text-muted">{sub}</span>
          </span>
          <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${nudgeEnabled(k) ? 'bg-accent' : 'bg-card2'}`}>
            <span className={`h-5 w-5 rounded-full bg-white transition ${nudgeEnabled(k) ? 'translate-x-5' : ''}`} />
          </span>
        </button>
      ))}
      {nudgeEnabled('weekly') && (
        <div>
          <div className="mb-1.5 text-xs text-muted">Weekly check-in day</div>
          <div className="flex flex-wrap gap-1.5">
            {DAY_NAMES.map((n, i) => <Chip key={n} active={weeklyDay() === i} onClick={() => setDay(i)}>{n}</Chip>)}
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted">These show as small cards on Home at the right time. Real push notifications will come with the app version.</p>
    </Card>
  );
}
