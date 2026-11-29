import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ActiveWorkoutBar, BottomNav } from './components/BottomNav';
import { RestTimerBar } from './components/RestTimerBar';
import { AuthProvider, useAuth } from './lib/auth';
import { cloudEnabled } from './lib/supabase';
import Home from './pages/Home';
import Login from './pages/Login';
import Workout from './pages/Workout';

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
  if (loading) return <div className="flex min-h-screen items-center justify-center text-4xl">🏋️</div>;
  if (cloudEnabled && !session) return <Login />;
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
        <Shell />
      </AuthProvider>
    </BrowserRouter>
  );
}
