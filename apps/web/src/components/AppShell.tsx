import type { AuthUser } from '@rebms/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { LANGUAGES, useI18n, type MessageKey } from '../i18n';
import { RoleBadge, fieldClass } from './ui';

export type View =
  | 'dashboard'
  | 'search'
  | 'listings'
  | 'leads'
  | 'visits'
  | 'deals'
  | 'reports'
  | 'brokers'
  | 'verification'
  | 'localities'
  | 'users'
  | 'settings'
  | 'status';

type NavItem = { id: View; labelKey: MessageKey };

/**
 * Twelve destinations do not fit on one row, which is what the previous tab
 * strip was trying to do. A rail on desktop and a drawer on a phone gives each
 * one a full-width target and room for the grouping to mean something.
 */
function navFor(user: AuthUser): { headingKey: MessageKey | null; items: NavItem[] }[] {
  const isAdmin = user.role === 'ADMIN';

  const work: NavItem[] = [
    { id: 'dashboard', labelKey: 'nav.dashboard' },
    { id: 'search', labelKey: 'nav.search' },
    { id: 'listings', labelKey: user.role === 'OWNER' ? 'nav.myListings' : 'nav.listings' },
    ...(user.role === 'OWNER'
      ? []
      : [
          {
            id: 'leads' as const,
            labelKey: (user.role === 'BROKER'
              ? 'nav.myLeads'
              : user.role === 'CLIENT'
                ? 'nav.myRequirements'
                : 'nav.leads') as MessageKey,
          },
        ]),
    { id: 'visits', labelKey: 'nav.visits' as MessageKey },
    { id: 'deals', labelKey: 'nav.deals' as MessageKey },
  ];

  // The API enforces every one of these; hiding a link only avoids offering
  // one that would 403.
  const administration: NavItem[] = isAdmin
    ? [
        { id: 'verification', labelKey: 'nav.verification' },
        { id: 'brokers', labelKey: 'nav.brokers' },
        { id: 'localities', labelKey: 'nav.localities' },
        { id: 'users', labelKey: 'nav.users' },
        { id: 'reports', labelKey: 'nav.reports' },
      ]
    : [];

  return [
    { headingKey: null, items: work },
    ...(administration.length
      ? [{ headingKey: 'nav.administration' as MessageKey, items: administration }]
      : []),
    {
      headingKey: null,
      items: [
        { id: 'settings' as const, labelKey: 'nav.settings' as MessageKey },
        { id: 'status' as const, labelKey: 'nav.status' as MessageKey },
      ],
    },
  ];
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="grid h-7 w-7 place-items-center rounded-md bg-emerald-700 text-xs font-extrabold text-white dark:bg-emerald-600"
      >
        R
      </span>
      <span className="text-sm font-extrabold tracking-tight">REBMS</span>
    </span>
  );
}

function NavList({
  user,
  view,
  onNavigate,
}: {
  user: AuthUser;
  view: View;
  onNavigate: (view: View) => void;
}) {
  const { t } = useI18n();

  return (
    <nav aria-label={t('nav.sections')} className="flex flex-col gap-6">
      {navFor(user).map((group, index) => (
        <div key={group.headingKey ?? index}>
          {group.headingKey && (
            <p className="px-3 pb-2 text-[0.68rem] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
              {t(group.headingKey)}
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={view === item.id ? 'page' : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    view === item.id
                      ? 'bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  }`}
                >
                  {t(item.labelKey)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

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
  const { t, language, setLanguage } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // A drawer that survives navigation hides the page the person just asked for.
  useEffect(() => setDrawerOpen(false), [view]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const account = (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-3 pt-4 dark:border-slate-800">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{user.fullName}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
      </div>
      <RoleBadge role={user.role} />
    </div>
  );

  const languagePicker = (
    <label className="px-3">
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as typeof language)}
        className={`${fieldClass} w-full py-1.5 text-xs`}
      >
        {LANGUAGES.map((option) => (
          <option key={option.code} value={option.code}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      {/* Desktop rail */}
      <aside className="hidden border-r border-slate-200 bg-slate-50/60 p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-6 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="px-3 pt-2">
          <Wordmark />
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavList user={user} view={view} onNavigate={onNavigate} />
        </div>
        <div className="flex flex-col gap-3">
          {languagePicker}
          {account}
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
          >
            {t('auth.signOut')}
          </button>
        </div>
      </aside>

      {/* Mobile bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-950/90">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={drawerOpen}
          aria-label={t('nav.openMenu')}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700"
        >
          ☰
        </button>
        <Wordmark />
        <RoleBadge role={user.role} />
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label={t('nav.closeMenu')}
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-slate-950/50"
          />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col gap-6 overflow-y-auto border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="px-3 pt-1">
              <Wordmark />
            </div>
            <div className="flex-1">
              <NavList user={user} view={view} onNavigate={onNavigate} />
            </div>
            {languagePicker}
            {account}
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
            >
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-10">{children}</main>
    </div>
  );
}
