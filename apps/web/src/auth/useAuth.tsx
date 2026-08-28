import { AuthUser, DevTokenResponse } from '@rebms/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, apiGet, apiSend, tokenStore } from '../lib/api';

type AuthState =
  { status: 'loading' } | { status: 'anonymous' } | { status: 'authenticated'; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  signIn(email: string): Promise<void>;
  signOut(): void;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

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
      // A rejected token is stale or belongs to a deactivated account; either
      // way the only sensible action is to drop it and show the login screen.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        tokenStore.clear();
      }
      setState({ status: 'anonymous' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (email: string) => {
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

  const signOut = useCallback(() => {
    tokenStore.clear();
    setState({ status: 'anonymous' });
  }, []);

  const value = useMemo(
    () => ({ state, signIn, signOut, refresh }),
    [state, signIn, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
