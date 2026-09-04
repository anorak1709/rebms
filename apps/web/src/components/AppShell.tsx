import type { AuthUser } from '@rebms/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  Banknote,
  Building2,
  CalendarClock,
  ChartNoAxesColumn,
  Ellipsis,
  Gauge,
  LogOut,
  type LucideIcon,
  MapPinned,
  Search,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  Waypoints,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LANGUAGES, useI18n, type MessageKey } from '../i18n';
import {
  SPRING,
  backdropVariants,
  dialogVariants,
  pageVariants,
  panelVariants,
} from '../lib/motion';
import { Kbd, RoleBadge, fieldClass } from './ui';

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

/** `key` is the second stroke of a `g` chord — `g` then `d` for the dashboard. */
type NavItem = { id: View; labelKey: MessageKey; key: string; icon: LucideIcon };

function navFor(user: AuthUser): { headingKey: MessageKey | null; items: NavItem[] }[] {
  const work: NavItem[] = [
    { id: 'dashboard', labelKey: 'nav.dashboard', key: 'd', icon: Gauge },
    { id: 'search', labelKey: 'nav.search', key: 's', icon: Search },
    {
      id: 'listings',
      labelKey: user.role === 'OWNER' ? 'nav.myListings' : 'nav.listings',
      key: 'l',
      icon: Building2,
    },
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
            key: 'k',
            icon: Waypoints,
          },
        ]),
    { id: 'visits', labelKey: 'nav.visits' as MessageKey, key: 'v', icon: CalendarClock },
    { id: 'deals', labelKey: 'nav.deals' as MessageKey, key: 'e', icon: Banknote },
  ];

  // The API enforces every one of these; hiding a link only avoids offering
  // one that would 403.
  const administration: NavItem[] =
    user.role === 'ADMIN'
      ? [
          { id: 'verification', labelKey: 'nav.verification', key: 'f', icon: BadgeCheck },
          { id: 'brokers', labelKey: 'nav.brokers', key: 'b', icon: UsersRound },
          { id: 'localities', labelKey: 'nav.localities', key: 'o', icon: MapPinned },
          { id: 'users', labelKey: 'nav.users', key: 'u', icon: Users },
          { id: 'reports', labelKey: 'nav.reports', key: 'r', icon: ChartNoAxesColumn },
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
        {
          id: 'settings' as const,
          labelKey: 'nav.settings' as MessageKey,
          key: ',',
          icon: Settings,
        },
        {
          id: 'status' as const,
          labelKey: 'nav.status' as MessageKey,
          key: 'y',
          icon: ShieldCheck,
        },
      ],
    },
  ];
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <motion.span
        aria-hidden="true"
        whileHover={{ rotate: -8, scale: 1.06 }}
        transition={SPRING}
        className="brand-gradient grid h-8 w-8 place-items-center rounded-md font-display text-sm font-extrabold text-white shadow-glow"
      >
        R
      </motion.span>
      <span className="font-display text-base font-extrabold tracking-tight">REBMS</span>
    </span>
  );
}

function NavList({
  user,
  view,
  onNavigate,
  showKeys = false,
}: {
  user: AuthUser;
  view: View;
  onNavigate: (view: View) => void;
  showKeys?: boolean;
}) {
  const { t } = useI18n();

  return (
    <nav aria-label={t('nav.sections')} className="flex flex-col gap-6">
      {navFor(user).map((group, index) => (
        <div key={group.headingKey ?? index}>
          {group.headingKey && (
            <p className="px-3 pb-2 text-2xs font-semibold uppercase tracking-wider text-slate-400">
              {t(group.headingKey)}
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = view === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                      active
                        ? 'text-emerald-700 dark:text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {/* One element, shared across every item: it slides to the
                        newly-selected row rather than being redrawn there. */}
                    {active && (
                      <motion.span
                        layoutId={`nav-active-${showKeys ? 'rail' : 'sheet'}`}
                        transition={SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 -z-10 rounded-md bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20 dark:bg-emerald-500/15"
                      />
                    )}
                    <item.icon
                      aria-hidden="true"
                      size={15}
                      strokeWidth={2.25}
                      className={
                        active ? '' : 'text-slate-400 transition-colors group-hover:text-slate-600'
                      }
                    />
                    <span className="flex-1">{t(item.labelKey)}</span>
                    {showKeys && (
                      <span className="opacity-0 transition-opacity group-hover:opacity-100">
                        <Kbd>g {item.key}</Kbd>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Surfaced because a shortcut nobody can discover is not a feature. */
function ShortcutSheet({ user, onClose }: { user: AuthUser; onClose: () => void }) {
  const { t } = useI18n();
  const groups = navFor(user);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.button
        variants={backdropVariants}
        initial="hidden"
        animate="show"
        exit="exit"
        type="button"
        aria-label={t('nav.closeMenu')}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
      />
      <motion.div
        variants={dialogVariants}
        initial="hidden"
        animate="show"
        exit="exit"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-float dark:border-slate-800 dark:bg-slate-900"
      >
        <h3 className="text-lg font-bold">Keyboard shortcuts</h3>
        <ul className="mt-4 flex flex-col gap-1">
          {groups
            .flatMap((group) => group.items)
            .map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between rounded-sm px-2 py-1.5 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <item.icon
                    aria-hidden="true"
                    size={14}
                    strokeWidth={2.25}
                    className="text-slate-400"
                  />
                  {t(item.labelKey)}
                </span>
                <Kbd>g {item.key}</Kbd>
              </li>
            ))}
          <li className="mt-2 flex items-center justify-between border-t border-slate-200 px-2 pt-3 text-xs dark:border-slate-800">
            <span className="text-slate-600 dark:text-slate-300">This list</span>
            <Kbd>?</Kbd>
          </li>
        </ul>
      </motion.div>
    </div>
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
  const [moreOpen, setMoreOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  /** Set by `g`, cleared by the next key or by the timeout. */
  const chord = useRef(false);

  useEffect(() => setMoreOpen(false), [view]);

  const targets = useMemo(() => {
    const map = new Map<string, View>();
    for (const group of navFor(user)) for (const item of group.items) map.set(item.key, item.id);
    return map;
  }, [user]);

  useEffect(() => {
    let timer: number | undefined;

    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      // Never steal a keystroke from someone who is typing.
      if (
        target &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === 'Escape') {
        setShortcutsOpen(false);
        setMoreOpen(false);
        chord.current = false;
        return;
      }
      if (event.key === '?') {
        setShortcutsOpen((open) => !open);
        return;
      }
      if (chord.current) {
        chord.current = false;
        window.clearTimeout(timer);
        const next = targets.get(event.key.toLowerCase());
        if (next) {
          event.preventDefault();
          onNavigate(next);
        }
        return;
      }
      if (event.key.toLowerCase() === 'g') {
        chord.current = true;
        // A chord that never expires would swallow the next unrelated keypress.
        timer = window.setTimeout(() => (chord.current = false), 1500);
      }
    }

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [targets, onNavigate]);

  const languagePicker = (
    <label className="block px-2">
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as typeof language)}
        className={`${fieldClass} w-full py-1 text-2xs`}
      >
        {LANGUAGES.map((option) => (
          <option key={option.code} value={option.code}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  // Five destinations reach the bottom bar; the rest live behind "More".
  const primary: View[] = ['dashboard', 'search', 'listings', 'deals'];
  const bottomItems = navFor(user)
    .flatMap((group) => group.items)
    .filter((item) => primary.includes(item.id));

  const initials = user.fullName
    .split(' ')
    .map((part: string) => part[0])
    .slice(0, 2)
    .join('');

  return (
    <div className="min-h-dvh bg-slate-50 md:grid md:grid-cols-[16rem_minmax(0,1fr)] dark:bg-slate-950">
      {/* Rail, 768px and up */}
      <aside className="hidden border-r border-slate-200 bg-white p-4 md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:gap-6 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="px-1 pt-1">
          <Wordmark />
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavList user={user} view={view} onNavigate={onNavigate} showKeys />
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          {languagePicker}
          <div className="flex items-center gap-2.5 rounded-md bg-slate-50 px-2.5 py-2 dark:bg-slate-800/60">
            <span
              aria-hidden="true"
              className="brand-gradient grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-2xs font-bold text-white"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{user.fullName}</p>
              <p className="truncate text-2xs text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center justify-between px-1">
            <RoleBadge role={user.role} />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Keyboard shortcuts"
                className="cursor-pointer rounded-sm p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Kbd>?</Kbd>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                aria-label={t('auth.signOut')}
                title={t('auth.signOut')}
                className="cursor-pointer rounded-sm p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <LogOut aria-hidden="true" size={15} strokeWidth={2.25} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Header, below 768px */}
      <header className="glass sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 md:hidden dark:border-slate-800">
        <Wordmark />
        <RoleBadge role={user.role} />
      </header>

      <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-5 sm:px-8 md:pb-12 md:pt-8">
        <AnimatePresence mode="wait">
          <motion.div key={view} variants={pageVariants} initial="hidden" animate="show" exit="exit">
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom navigation, below 768px */}
      <nav
        aria-label={t('nav.sections')}
        className="glass fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 pb-[env(safe-area-inset-bottom)] md:hidden dark:border-slate-800"
      >
        {bottomItems.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex cursor-pointer flex-col items-center gap-1 px-1 py-2.5 text-2xs font-medium transition-colors ${
                active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="nav-active-bottom"
                  transition={SPRING}
                  aria-hidden="true"
                  className="brand-gradient absolute inset-x-4 top-0 h-0.5 rounded-full"
                />
              )}
              <item.icon aria-hidden="true" size={17} strokeWidth={2.25} />
              {t(item.labelKey)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className="flex cursor-pointer flex-col items-center gap-1 px-1 py-2.5 text-2xs font-medium text-slate-500"
        >
          <Ellipsis aria-hidden="true" size={17} strokeWidth={2.25} />
          More
        </button>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <motion.button
              variants={backdropVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              type="button"
              aria-label={t('nav.closeMenu')}
              onClick={() => setMoreOpen(false)}
              className="absolute inset-0 bg-slate-950/40"
            />
            <motion.div
              variants={panelVariants}
              initial="hidden"
              animate="show"
              exit="exit"
              className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-lg border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <NavList user={user} view={view} onNavigate={onNavigate} />
              <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                {languagePicker}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-2 text-left text-xs text-slate-500 dark:text-slate-400"
                >
                  {t('auth.signOut')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shortcutsOpen && <ShortcutSheet user={user} onClose={() => setShortcutsOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
