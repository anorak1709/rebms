import type { AuthUser } from '@rebms/shared';
import type { ReactNode } from 'react';
import { RoleBadge } from './ui';

export type View = 'dashboard' | 'search' | 'listings' | 'verification' | 'users' | 'status';

export function AppShell({
  user,
  view,
  onNavigate,
  onSignOut,
  children,
}: {
  user: AuthUser;
  view: View;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  // The API enforces the ADMIN restriction; hiding the tab only avoids
  // offering a link that would 403.
  const tabs: { id: View; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'search', label: 'Search' },
    { id: 'listings', label: user.role === 'OWNER' ? 'My listings' : 'Listings' },
    ...(user.role === 'ADMIN'
      ? [
          { id: 'verification' as const, label: 'Verification' },
          { id: 'users' as const, label: 'Users' },
        ]
      : []),
    { id: 'status', label: 'Status' },
  ];

  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              REBMS
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{user.fullName}</p>
          </div>
          <div className="flex items-center gap-3">
            <RoleBadge role={user.role} />
            <button
              type="button"
              onClick={onSignOut}
              className="text-sm text-slate-600 underline-offset-4 hover:underline dark:text-slate-400"
            >
              Sign out
            </button>
          </div>
        </div>

        <nav className="mx-auto max-w-3xl px-6" aria-label="Sections">
          <ul className="flex gap-6">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  aria-current={view === tab.id ? 'page' : undefined}
                  className={`-mb-px border-b-2 pb-3 text-sm transition-colors ${
                    view === tab.id
                      ? 'border-slate-900 font-medium dark:border-slate-100'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-8">{children}</main>
    </div>
  );
}
