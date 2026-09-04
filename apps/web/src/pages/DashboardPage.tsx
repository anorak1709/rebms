import { Notification } from '@rebms/shared';
import { motion } from 'framer-motion';
import { BellRing, Check, CircleCheck, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { useAuth } from '../auth/useAuth';
import { apiGet, apiVoid } from '../lib/api';
import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  RoleBadge,
  SectionHeading,
  StatCard,
} from '../components/ui';
import { SPRING, listContainer, listItem } from '../lib/motion';

const NotificationList = z.array(Notification);

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Time-of-day greeting, because a dashboard that knows the hour feels alive. */
function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { state } = useAuth();
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setNotifications(await apiGet('/notifications', NotificationList));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load notifications');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    await apiVoid(`/notifications/${id}/read`, { method: 'PATCH' });
    await load();
  }

  if (state.status !== 'authenticated') return null;
  const { user } = state;
  const unread = notifications?.filter((item) => !item.readAt).length ?? 0;

  const firstName = user.fullName.split(' ')[0];

  return (
    <div className="space-y-7">
      {/* The masthead: a gradient panel that gives the landing screen a centre
          of gravity instead of opening on a form. */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING}
        className="brand-gradient relative overflow-hidden rounded-2xl p-7 text-white shadow-glow-lg sm:p-9"
      >
        <div
          aria-hidden="true"
          className="animate-aurora pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/20 blur-3xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-white/75">{greeting()},</p>
            <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              {firstName}
            </h1>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-white/80">
              Every enquiry, visit and negotiation here is traceable to the broker who introduced
              it.
            </p>
          </div>
          <RoleBadge role={user.role} />
        </div>
      </motion.section>

      <motion.div
        variants={listContainer}
        initial="hidden"
        animate="show"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard
          label="Unread notifications"
          value={notifications ? unread : '—'}
          hint={unread === 0 ? 'You are all caught up' : 'Waiting on your attention'}
          icon={BellRing}
          tone="brand"
        />
        <StatCard
          label="Email"
          value={user.emailVerifiedAt ? 'Verified' : 'Unverified'}
          hint={user.email}
          icon={Mail}
          tone={user.emailVerifiedAt ? 'emerald' : 'amber'}
        />
        <StatCard
          label="Phone"
          value={user.phoneVerifiedAt ? 'Verified' : 'Pending'}
          hint={user.phoneVerifiedAt ? 'Confirmed by OTP' : 'OTP is not implemented yet'}
          icon={ShieldCheck}
          tone={user.phoneVerifiedAt ? 'emerald' : 'amber'}
        />
      </motion.div>

      <Card>
        <SectionHeading
          icon={BellRing}
          action={
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => void load()}>
              Refresh
            </Button>
          }
        >
          Notifications
          {unread > 0 && (
            <span className="ml-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-2xs font-semibold text-emerald-700 dark:text-emerald-400">
              {unread} new
            </span>
          )}
        </SectionHeading>

        {error && (
          <div className="mt-4">
            <ErrorNote message={error} />
          </div>
        )}

        {notifications && notifications.length === 0 && (
          <div className="mt-5">
            <EmptyState title="Nothing yet" icon={CircleCheck}>
              An administrator changing your account status raises one.
            </EmptyState>
          </div>
        )}

        <motion.ul
          variants={listContainer}
          initial="hidden"
          animate="show"
          className="mt-3 divide-y divide-slate-100 dark:divide-slate-800"
        >
          {notifications?.map((item) => (
            <motion.li
              key={item.id}
              variants={listItem}
              className="group flex items-start justify-between gap-4 rounded-md px-2 py-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <div className="flex min-w-0 gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md ${
                    item.readAt
                      ? 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <BellRing size={14} strokeWidth={2.25} />
                </span>
                <div className="min-w-0">
                  <p
                    className={
                      item.readAt
                        ? 'text-sm text-slate-500 dark:text-slate-400'
                        : 'text-sm font-semibold'
                    }
                  >
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.body}
                  </p>
                  <p className="mt-1.5 font-mono text-2xs text-slate-400">
                    {item.event} · {formatWhen(item.createdAt)}
                  </p>
                </div>
              </div>
              {!item.readAt && (
                <Button
                  variant="quiet"
                  size="sm"
                  icon={Check}
                  onClick={() => void markRead(item.id)}
                >
                  Mark read
                </Button>
              )}
            </motion.li>
          ))}
        </motion.ul>
      </Card>
    </div>
  );
}
