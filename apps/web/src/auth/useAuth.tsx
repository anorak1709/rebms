import { AuthUser, DevTokenResponse, type RegisterRequest } from '@rebms/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, apiGet, apiSend, tokenStore } from '../lib/api';
import { supabase } from '../lib/supabase';

type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  /** Signed in with the provider, but no application account yet. */
  | { status: 'unregistered'; email: string }
  | { status: 'authenticated'; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  /** Local mode takes an email alone; hosted mode needs the password too. */
  signIn(email: string, password?: string): Promise<void>;
  signUp(email: string, password: string): Promise<{ needsEmailConfirmation: boolean }>;
  completeRegistration(details: RegisterRequest): Promise<void>;
  resendConfirmation(email: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setState({ status: 'anonymous' });
      return;
    }
    try {
      setState({ status: 'authenticated', user: await apiGet('/auth/me', AuthUser) });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        // With a provider session in hand the token itself is sound, so a 401
        // means the identity has no account here yet — a sign-up to finish,
        // not a failure to report.
        const session = supabase ? (await supabase.auth.getSession()).data.session : null;
        if (session?.user.email && error.status === 401) {
          setState({ status: 'unregistered', email: session.user.email });
          return;
        }
        tokenStore.clear();
      }
      setState({ status: 'anonymous' });
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      void refresh();
      return;
    }

    // The provider owns the session and refreshes it on its own; this keeps the
    // API client's copy of the access token in step, including after a silent
    // refresh an hour from now.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) tokenStore.set(session.access_token);
      else tokenStore.clear();
      void refresh();
    });

    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password?: string) => {
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: password ?? '',
        });
        if (error) throw new Error(error.message);
        return; // onAuthStateChange refreshes.
      }

      const { accessToken } = await apiSend('/auth/dev-token', DevTokenResponse, {
        method: 'POST',
        body: { email },
        authenticated: false,
      });
      tokenStore.set(accessToken);
      await refresh();
    },
    [refresh],
  );

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Sign-up needs a hosted identity provider');

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(error.message);

    // No session means the project requires a confirmed address first.
    return { needsEmailConfirmation: data.session === null };
  }, []);

  const completeRegistration = useCallback(
    async (details: RegisterRequest) => {
      await apiSend('/auth/register', AuthUser, { method: 'POST', body: details });
      await refresh();
    },
    [refresh],
  );

  const resendConfirmation = useCallback(async (email: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) throw new Error(error.message);
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      // A failed sign-out must still clear this tab, or the screen keeps
      // showing an account the person believes they have left.
      if (error) console.warn(message(error, 'Sign out failed'));
    }
    tokenStore.clear();
    setState({ status: 'anonymous' });
  }, []);

  const value = useMemo(
    () => ({ state, signIn, signUp, completeRegistration, resendConfirmation, signOut, refresh }),
    [state, signIn, signUp, completeRegistration, resendConfirmation, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
