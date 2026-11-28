import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ActiveWorkoutBar, BottomNav } from './components/BottomNav';
import { RestTimerBar } from './components/RestTimerBar';
import { AuthProvider, useAuth } from './lib/auth';
import { cloudEnabled } from './lib/supabase';
import Body from './pages/Body';
import ExerciseDetail from './pages/ExerciseDetail';
import Food from './pages/Food';
import History from './pages/History';
import Home from './pages/Home';
import Library from './pages/Library';
import Login from './pages/Login';
import Progress from './pages/Progress';
import { RoutineEdit, Routines } from './pages/Routines';
import Settings from './pages/Settings';
import Workout from './pages/Workout';
import WorkoutDetail from './pages/WorkoutDetail';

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
