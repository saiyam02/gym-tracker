import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cloudEnabled, supabase } from './supabase';
import { clearLocal, ensureLocalOwner, startSyncLoop, syncNow } from './sync';

interface AuthCtx {
  session: Session | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({ session: null, loading: false, signIn: async () => {}, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(cloudEnabled);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        await ensureLocalOwner(data.session.user.id);
        startSyncLoop();
      }
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, s) => {
      if (s && event === 'SIGNED_IN') {
        await ensureLocalOwner(s.user.id);
        setSession(s);
        startSyncLoop();
        void syncNow();
      } else {
        setSession(s);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
  };

  const signOut = async () => {
    if (!supabase) return;
    await syncNow(); // push anything pending before wiping local data
    await supabase.auth.signOut();
    await clearLocal();
    window.location.href = '/';
  };

  return <Ctx.Provider value={{ session, loading, signIn, signOut }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
