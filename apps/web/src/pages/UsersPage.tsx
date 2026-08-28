import { AuditEntry, AuthUser } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { apiGet, apiSend } from '../lib/api';
import { Button, Card, ErrorNote, RoleBadge } from '../components/ui';

const UserList = z.array(AuthUser);
const AuditList = z.array(AuditEntry);

/** Admin-only. The API enforces that too; this only avoids showing a dead tab. */
export function UsersPage() {
  const [users, setUsers] = useState<AuthUser[] | null>(null);
  const [audit, setAudit] = useState<{ userId: string; entries: AuditEntry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await apiGet('/users', UserList));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load users');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(user: AuthUser) {
    setBusyId(user.id);
    setError(null);
    try {
      await apiSend(`/users/${user.id}/status`, AuthUser, {
        method: 'PATCH',
        body: { isActive: !user.isActive },
      });
      await load();
      if (audit?.userId === user.id) await showAudit(user.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the account');
    } finally {
      setBusyId(null);
    }
  }

  async function showAudit(userId: string) {
    setAudit({ userId, entries: await apiGet(`/users/${userId}/audit`, AuditList) });
  }

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Users
        </h2>
        {error && (
          <div className="mt-4">
            <ErrorNote message={error} />
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-lg text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium sr-only">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users?.map((user) => (
                <tr key={user.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium">{user.fullName}</div>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {user.email}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <RoleBadge role={user.role} />
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={
                        user.isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }
                    >
                      {user.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="py-3">
                    <div className="flex justify-end gap-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void showAudit(user.id)}
                        className="text-slate-600 underline-offset-4 hover:underline dark:text-slate-400"
                      >
                        Audit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === user.id}
                        onClick={() => void toggle(user)}
                        className="font-medium text-slate-800 underline-offset-4 hover:underline disabled:opacity-50 dark:text-slate-200"
                      >
                        {user.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {audit && (
        <Card>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audit trail
            </h2>
            <Button variant="ghost" onClick={() => setAudit(null)}>
              Close
            </Button>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Append-only. The application role has UPDATE, DELETE and TRUNCATE revoked on this table.
          </p>
          {audit.entries.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No recorded changes.</p>
          ) : (
            <ul className="mt-4 space-y-2 font-mono text-xs">
              {audit.entries.map((entry) => (
                <li key={entry.id} className="flex flex-wrap gap-x-3 gap-y-1">
                  <span className="text-slate-400">
                    {new Date(entry.occurredAt).toLocaleString()}
                  </span>
                  <span className="font-medium">{entry.action}</span>
                  <span className="text-slate-500">
                    by {entry.actorId ? `${entry.actorId.slice(0, 8)}…` : 'system'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
