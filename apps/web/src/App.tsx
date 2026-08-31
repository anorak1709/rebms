import { useState } from 'react';
import { AuthProvider, useAuth } from './auth/useAuth';
import { AppShell, type View } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ListingsPage } from './pages/ListingsPage';
import { SearchPage } from './pages/SearchPage';
import { LoginPage } from './pages/LoginPage';
import { StatusPage } from './pages/StatusPage';
import { UsersPage } from './pages/UsersPage';
import { VerificationPage } from './pages/VerificationPage';

function Routes() {
  const { state, signOut } = useAuth();
  const [view, setView] = useState<View>('dashboard');

  if (state.status === 'loading') {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-slate-500 dark:text-slate-400">
        Loading…
      </main>
    );
  }

  if (state.status === 'anonymous') {
    return <LoginPage />;
  }

  // A non-admin could only reach an admin view by their role changing under them.
  const adminOnly: View[] = ['users', 'verification'];
  const active = adminOnly.includes(view) && state.user.role !== 'ADMIN' ? 'dashboard' : view;

  return (
    <AppShell user={state.user} view={active} onNavigate={setView} onSignOut={signOut}>
      {active === 'dashboard' && <DashboardPage />}
      {active === 'search' && <SearchPage />}
      {active === 'listings' && <ListingsPage user={state.user} />}
      {active === 'verification' && <VerificationPage user={state.user} />}
      {active === 'users' && <UsersPage />}
      {active === 'status' && <StatusPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes />
    </AuthProvider>
  );
}
