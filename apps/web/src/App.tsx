import { MotionConfig } from 'framer-motion';
import { Suspense, lazy, useState } from 'react';
import { AuthProvider, useAuth } from './auth/useAuth';
import { I18nProvider } from './i18n';
import { AppShell, type View } from './components/AppShell';
import { Skeleton } from './components/ui';
import { BrokersPage } from './pages/BrokersPage';
import { DashboardPage } from './pages/DashboardPage';
import { DealsPage } from './pages/DealsPage';
import { LeadsPage } from './pages/LeadsPage';
import { ListingsPage } from './pages/ListingsPage';
import { LocalitiesPage } from './pages/LocalitiesPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatusPage } from './pages/StatusPage';

/**
 * The map and the charts are the two heaviest things in the build, and most
 * sessions open neither: a client browsing on a phone should not pay for
 * MapLibre and Recharts before the dashboard has painted. Split out, they load
 * when someone actually opens search or reporting.
 */
const SearchPage = lazy(() =>
  import('./pages/SearchPage').then((module) => ({ default: module.SearchPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((module) => ({ default: module.ReportsPage })),
);
import { UsersPage } from './pages/UsersPage';
import { VerificationPage } from './pages/VerificationPage';
import { VisitsPage } from './pages/VisitsPage';

function Routes() {
  const { state, signOut } = useAuth();
  const [view, setView] = useState<View>('dashboard');

  if (state.status === 'loading') {
    return (
      <main className="mx-auto flex max-w-5xl flex-col gap-3 px-6 py-16">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </main>
    );
  }

  if (state.status === 'anonymous') {
    return <LoginPage />;
  }

  // Verified with the identity provider, but no application account yet.
  if (state.status === 'unregistered') {
    return <RegisterPage email={state.email} />;
  }

  // A non-admin could only reach an admin view by their role changing under them.
  const adminOnly: View[] = ['users', 'verification', 'brokers', 'reports', 'localities'];
  const active = adminOnly.includes(view) && state.user.role !== 'ADMIN' ? 'dashboard' : view;

  return (
    <AppShell user={state.user} view={active} onNavigate={setView} onSignOut={() => void signOut()}>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        {active === 'dashboard' && <DashboardPage />}
        {active === 'search' && <SearchPage user={state.user} />}
        {active === 'listings' && <ListingsPage user={state.user} />}
        {active === 'leads' && <LeadsPage user={state.user} />}
        {active === 'visits' && <VisitsPage user={state.user} />}
        {active === 'deals' && <DealsPage user={state.user} />}
        {active === 'reports' && <ReportsPage />}
        {active === 'brokers' && <BrokersPage />}
        {active === 'verification' && <VerificationPage user={state.user} />}
        {active === 'localities' && <LocalitiesPage />}
        {active === 'users' && <UsersPage />}
        {active === 'settings' && <SettingsPage user={state.user} />}
        {active === 'status' && <StatusPage />}
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
