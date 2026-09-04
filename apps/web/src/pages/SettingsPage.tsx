import type { AuthUser, NotificationChannel, NotificationPreference } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorNote, RoleBadge, SectionHeading, Skeleton } from '../components/ui';
import {
  CHANNEL_DEFAULTS,
  EVENT_LABELS,
  fetchPreferences,
  savePreferences,
} from '../lib/notifications';

const CHANNELS: Exclude<NotificationChannel, 'IN_APP'>[] = ['EMAIL', 'SMS'];

/**
 * FR-12's preference settings. In-app is not offered as a switch because it is
 * not a delivery channel — it is the notification record itself, and the API
 * rejects a preference row for it.
 */
export function SettingsPage({ user }: { user: AuthUser }) {
  const [preferences, setPreferences] = useState<NotificationPreference[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      setPreferences(await fetchPreferences());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load your preferences');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Absent means "never changed", which is the default rather than false. */
  function isEnabled(event: string, channel: Exclude<NotificationChannel, 'IN_APP'>): boolean {
    const row = preferences?.find((p) => p.event === event && p.channel === channel);
    return row ? row.enabled : CHANNEL_DEFAULTS[channel];
  }

  function toggle(event: string, channel: Exclude<NotificationChannel, 'IN_APP'>) {
    setSaved(false);
    setPreferences((current) => {
      const rest = (current ?? []).filter((p) => !(p.event === event && p.channel === channel));
      return [
        ...rest,
        {
          event: event as NotificationPreference['event'],
          channel,
          enabled: !isEnabled(event, channel),
        },
      ];
    });
  }

  function save() {
    if (!preferences) return;
    setSaving(true);
    setError(null);
    savePreferences(preferences)
      .then((next) => {
        setPreferences(next);
        setSaved(true);
      })
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : 'Those preferences were refused'),
      )
      .finally(() => setSaving(false));
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <SectionHeading>Account</SectionHeading>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-lg font-semibold">{user.fullName}</span>
          <RoleBadge role={user.role} />
        </div>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Email
            </dt>
            <dd className="mt-0.5 font-mono text-sm">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Verification
            </dt>
            <dd className="mt-0.5 text-sm">
              Email {user.emailVerifiedAt ? 'verified' : 'not verified'} · phone{' '}
              {user.phoneVerifiedAt ? 'verified' : 'not verified yet'}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <SectionHeading
          action={
            <div className="flex items-center gap-3">
              {saved && (
                <span className="text-sm text-emerald-700 dark:text-emerald-400">Saved</span>
              )}
              <Button disabled={saving || !preferences} onClick={save}>
                {saving ? 'Saving…' : 'Save preferences'}
              </Button>
            </div>
          }
        >
          How you hear from us
        </SectionHeading>

        <p className="mt-2 max-w-prose text-sm text-slate-600 dark:text-slate-400">
          Everything still appears in the app — these switches only control what leaves it. Text
          messages are off by default: the gateway is not live yet, and each message will cost money
          once it is.
        </p>

        {error && (
          <div className="mt-4">
            <ErrorNote message={error} />
          </div>
        )}

        {!preferences && (
          <div className="mt-5 flex flex-col gap-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        )}

        {preferences && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 text-left font-semibold">Event</th>
                  <th className="px-3 py-2 text-center font-semibold">In app</th>
                  {CHANNELS.map((channel) => (
                    <th key={channel} className="px-3 py-2 text-center font-semibold">
                      {channel === 'EMAIL' ? 'Email' : 'SMS'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {EVENT_LABELS.map(({ event, label, blurb }) => (
                  <tr key={event}>
                    <td className="py-3 pr-4">
                      <span className="font-medium">{label}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {blurb}
                      </span>
                    </td>
                    <td className="px-3 text-center text-slate-400" title="Always on">
                      ✓
                    </td>
                    {CHANNELS.map((channel) => (
                      <td key={channel} className="px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isEnabled(event, channel)}
                          onChange={() => toggle(event, channel)}
                          aria-label={`${label} by ${channel === 'EMAIL' ? 'email' : 'SMS'}`}
                          className="h-4 w-4 accent-emerald-700"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
