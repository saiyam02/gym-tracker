import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cloudEnabled, supabase } from './supabase';
import { clearLocal, ensureLocalOwner, startSyncLoop, syncNow } from './sync';
import { setTelemetryUser, track } from './telemetry';

interface AuthCtx {
  session: Session | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithEmail: (email: string, password: string, name?: string) => Promise<{ error: string | null; needsVerification?: boolean }>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  session: null,
  loading: false,
  signIn: async () => {},
  signInWithEmail: async () => ({ error: null }),
  signUpWithEmail: async () => ({ error: null }),
  resetPassword: async () => ({ error: null }),
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(cloudEnabled);

  useEffect(() => {
    if (!supabase) return;
    let settled = false;
    const finishLoading = () => {
      if (!settled) {
        settled = true;
        setLoading(false);
      }
    };
    // Hard safety net: never trap the user on the splash icon if storage/auth hangs
    const guard = setTimeout(finishLoading, 4000);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (data.session) {
          try {
            await ensureLocalOwner(data.session.user.id);
          } catch {
            /* keep app usable even if IndexedDB is temporarily busy */
          }
          startSyncLoop();
        }
        setSession(data.session);
        setTelemetryUser(data.session?.user.id ?? null, data.session?.access_token ?? null);
      })
      .catch(() => {
        /* ignore and allow app to render */
      })
      .finally(() => {
        clearTimeout(guard);
        finishLoading();
      });

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, s) => {
      setTelemetryUser(s?.user.id ?? null, s?.access_token ?? null);
      if (s && event === 'SIGNED_IN') {
        try {
          await ensureLocalOwner(s.user.id);
        } catch {
          /* ignore */
        }
        setSession(s);
        finishLoading();
        startSyncLoop();
        void syncNow();
      } else {
        setSession(s);
        if (event === 'INITIAL_SESSION') finishLoading();
      }
    });
    return () => {
      clearTimeout(guard);
      sub.subscription.unsubscribe();
    };
  }, []);

  const readRefProps = () => {
    try {
      const refSource = sessionStorage.getItem('korsen:ref_source') || undefined;
      const refName =
        new URLSearchParams(window.location.search).get('ref')?.trim() ||
        sessionStorage.getItem('korsen:ref_name')?.trim() ||
        undefined;
      return {
        ...(refSource ? { refSource } : {}),
        ...(refName ? { refName: refName.slice(0, 40) } : {}),
      };
    } catch {
      return {};
    }
  };

  const signIn = async () => {
    if (!supabase) return;
    track('auth_signin', { method: 'google', ...readRefProps() });
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!supabase) return { error: 'Cloud sign-in is not configured.' };
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!error) track('auth_signin', { method: 'email', ...readRefProps() });
    return { error: error ? error.message : null };
  };

  const signUpWithEmail = async (email: string, password: string, name?: string) => {
    if (!supabase) return { error: 'Cloud sign-in is not configured.' };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: name?.trim() ? { full_name: name.trim() } : undefined,
      },
    });
    if (error) return { error: error.message };
    track('auth_signup', { method: 'email', ...readRefProps() });
    // If email confirmation is enabled in Supabase, session will be null until they click the link
    return { error: null, needsVerification: !data.session };
  };

  const resetPassword = async (email: string) => {
    if (!supabase) return { error: 'Cloud sign-in is not configured.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    return { error: error ? error.message : null };
  };

  const signOut = async () => {
    if (!supabase) return;
    await syncNow(); // push anything pending before wiping local data
    await supabase.auth.signOut();
    await clearLocal();
    window.location.href = '/';
  };

  return (
    <Ctx.Provider value={{ session, loading, signIn, signInWithEmail, signUpWithEmail, resetPassword, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
