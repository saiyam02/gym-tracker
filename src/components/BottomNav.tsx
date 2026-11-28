import { CalendarDays, Dumbbell, Home, LineChart, ListChecks, Utensils } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useActive } from '../lib/hooks';
import { fmtClock } from '../lib/stats';
import { useEffect, useState } from 'react';

const TABS = [
  { to: '/', icon: Home, label: 'Home' },
  { to: '/food', icon: Utensils, label: 'Food' },
  { to: '/history', icon: CalendarDays, label: 'History' },
  { to: '/routines', icon: ListChecks, label: 'Routines' },
  { to: '/exercises', icon: Dumbbell, label: 'Exercises' },
  { to: '/progress', icon: LineChart, label: 'Progress' },
];

export function BottomNav() {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-lg">
        {TABS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] ${isActive ? 'text-accent' : 'text-muted'}`}
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** Shows "workout in progress" when you navigate away from the workout screen. */
export function ActiveWorkoutBar() {
  const active = useActive();
  const loc = useLocation();
  const nav = useNavigate();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!active || loc.pathname === '/workout') return null;
  const elapsed = (Date.now() - new Date(active.started_at).getTime()) / 1000;
  return (
    <button
      onClick={() => nav('/workout')}
      className="fixed inset-x-0 bottom-[68px] z-30 mx-auto flex w-[calc(100%-24px)] max-w-[calc(32rem-24px)] items-center gap-3 rounded-2xl bg-accent px-4 py-3 text-left text-black shadow-xl"
    >
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-black/50" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-black" />
      </span>
      <span className="flex-1 truncate font-semibold">{active.name}</span>
      <span className="font-mono text-sm tabular-nums">{fmtClock(elapsed)}</span>
    </button>
  );
}
