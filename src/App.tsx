import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ActiveWorkoutBar, BottomNav } from './components/BottomNav';
import { RestTimerBar } from './components/RestTimerBar';
import { AuthProvider, useAuth } from './lib/auth';
import { DEFAULT_SETTINGS, updateSettings, useSettingsRow } from './lib/hooks';
import { cloudEnabled } from './lib/supabase';
import { getSyncState, subscribeSync } from './lib/sync';
import type { SettingsRow } from './types';
import Home from './pages/Home';
import Login from './pages/Login';
import Workout from './pages/Workout';

const Onboarding = lazy(() => import('./pages/Onboarding'));

// Code-split secondary routes so unchanging chunks stay cached on the phone across deploys (saves Vercel bandwidth)
const Food = lazy(() => import('./pages/Food'));
const History = lazy(() => import('./pages/History'));
const WorkoutDetail = lazy(() => import('./pages/WorkoutDetail'));
const Body = lazy(() => import('./pages/Body'));
const Routines = lazy(() => import('./pages/Routines').then((m) => ({ default: m.Routines })));
const RoutineEdit = lazy(() => import('./pages/Routines').then((m) => ({ default: m.RoutineEdit })));
const Library = lazy(() => import('./pages/Library'));
const ExerciseDetail = lazy(() => import('./pages/ExerciseDetail'));
const Progress = lazy(() => import('./pages/Progress'));
const PublicShare = lazy(() => import('./pages/PublicShare'));
const Settings = lazy(() => import('./pages/Settings'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Shell() {
  const { session, loading } = useAuth();
  if (loading) return <Splash />;
  if (cloudEnabled && !session) return <Login />;
  return <OnboardingGate />;
}

const Splash = ({ text }: { text?: string }) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-3">
    <div className="text-4xl">🏋️</div>
    {text && <div className="text-sm text-muted">{text}</div>}
  </div>
);

/** Profile fields the core maths can't work without (weight is checked separately). */
const hasBasics = (s: SettingsRow) => !!(s.sex && s.birth_year && s.height_cm && s.experience && s.nutrition_goal);

/**
 * Shows the first-time setup wizard until the basics are filled in.
 * On a new device we wait (max 5 s) for the first cloud sync so returning users don't see setup again.
 */
function OnboardingGate() {
  const row = useSettingsRow();
  const sync = useSyncExternalStore(subscribeSync, getSyncState);
  const [waited, setWaited] = useState(false);
  const [inWizard, setInWizard] = useState(false);
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('onboarding');

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 5000);
    return () => clearTimeout(t);
  }, []);

  const awaitingFirstSync = cloudEnabled && navigator.onLine && !row && !sync.lastSyncedAt && !waited;
  const needs = preview || (row !== undefined && !awaitingFirstSync && !row?.onboarded_at && !(row && hasBasics(row)));

  // existing users who already filled in the basics before setup existed: mark them as onboarded silently
  useEffect(() => {
    if (!preview && row && !row.onboarded_at && hasBasics(row)) void updateSettings({ onboarded_at: new Date().toISOString() });
  }, [row, preview]);

  useEffect(() => {
    if (needs) setInWizard(true);
  }, [needs]);

  if (row === undefined || awaitingFirstSync) return <Splash text={awaitingFirstSync ? 'Loading your data…' : undefined} />;
  if (needs || inWizard) {
    return (
      <Suspense fallback={<Splash />}>
        <Onboarding
          settings={row ?? DEFAULT_SETTINGS}
          preview={preview}
          onFinish={() => {
            setInWizard(false);
            if (preview) window.location.href = '/';
          }}
        />
      </Suspense>
    );
  }
  return <AppRoutes />;
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/food" element={<Food />} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<WorkoutDetail />} />
          <Route path="/body" element={<Body />} />
          <Route path="/routines" element={<Routines />} />
          <Route path="/routines/:id" element={<RoutineEdit />} />
          <Route path="/exercises" element={<Library />} />
          <Route path="/exercises/:id" element={<ExerciseDetail />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <ActiveWorkoutBar />
      <RestTimerBar />
      <BottomNav />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route
            path="/p/:slug"
            element={
              <Suspense fallback={<Splash />}>
                <PublicShare />
              </Suspense>
            }
          />
          <Route path="*" element={<Shell />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
