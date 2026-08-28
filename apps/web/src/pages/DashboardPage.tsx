import { Notification } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { useAuth } from '../auth/useAuth';
import { apiGet, apiVoid } from '../lib/api';
import { Button, Card, ErrorNote, RoleBadge } from '../components/ui';

const NotificationList = z.array(Notification);

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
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

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Signed in as
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-lg font-semibold">{user.fullName}</span>
          <RoleBadge role={user.role} />
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4 sm:block">
            <dt className="text-slate-500 dark:text-slate-400">Email</dt>
            <dd className="font-mono text-xs sm:mt-0.5">{user.email}</dd>
          </div>
          <div className="flex justify-between gap-4 sm:block">
            <dt className="text-slate-500 dark:text-slate-400">Email verified</dt>
            <dd className="sm:mt-0.5">{user.emailVerifiedAt ? 'Yes' : 'No'}</dd>
          </div>
          <div className="flex justify-between gap-4 sm:block">
            <dt className="text-slate-500 dark:text-slate-400">Phone verified</dt>
            <dd className="sm:mt-0.5">
              {user.phoneVerifiedAt ? 'Yes' : 'Not yet — OTP is not implemented'}
            </dd>
          </div>
          {user.brokerProfileId && (
            <div className="flex justify-between gap-4 sm:block">
              <dt className="text-slate-500 dark:text-slate-400">Broker profile</dt>
              <dd className="font-mono text-xs sm:mt-0.5">{user.brokerProfileId.slice(0, 8)}…</dd>
            </div>
          )}
        </dl>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Notifications{unread > 0 && ` · ${unread} unread`}
          </h2>
          <Button variant="ghost" onClick={() => void load()}>
            Refresh
          </Button>
        </div>

        {error && (
          <div className="mt-4">
            <ErrorNote message={error} />
          </div>
        )}

        {notifications && notifications.length === 0 && (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            Nothing yet. An administrator changing your account status raises one.
          </p>
        )}

        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {notifications?.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-4 py-3">
              <div>
                <p className={item.readAt ? 'text-slate-500 dark:text-slate-400' : 'font-medium'}>
                  {!item.readAt && (
                    <span
                      aria-label="unread"
                      className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle"
                    />
                  )}
                  {item.title}
                </p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{item.body}</p>
                <p className="mt-1 font-mono text-xs text-slate-400">
                  {item.event} · {formatWhen(item.createdAt)}
                </p>
              </div>
              {!item.readAt && (
                <button
                  type="button"
                  onClick={() => void markRead(item.id)}
                  className="shrink-0 text-sm text-slate-600 underline-offset-4 hover:underline dark:text-slate-400"
                >
                  Mark read
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
