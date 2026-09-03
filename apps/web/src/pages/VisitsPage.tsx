import type { AuthUser, InterestLevel, SiteVisit, VisitStatus } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorNote } from '../components/ui';
import {
  defaultSlot,
  fetchVisits,
  rescheduleVisit,
  toIso,
  transitionVisit,
  VISIT_ACTIONS,
  VISIT_LABELS,
} from '../lib/visits';

const STATUS_STYLE: Record<VisitStatus, string> = {
  PROPOSED: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  CONFIRMED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  COMPLETED: 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900',
  CANCELLED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  NO_SHOW: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
};

const INTEREST: InterestLevel[] = ['HOT', 'WARM', 'COLD'];

/** FR-08. Completion needs an outcome, so it gets a small form of its own. */
function VisitActions({ visit, onDone }: { visit: SiteVisit; onDone: () => void }) {
  const [mode, setMode] = useState<'none' | 'complete' | 'reschedule'>('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setMode('none');
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  const field =
    'rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900';

  if (mode === 'complete') {
    return (
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void run(() =>
            transitionVisit(visit.id, 'COMPLETED', {
              interestLevel: String(form.get('interestLevel')) as InterestLevel,
              feedback: String(form.get('feedback') || '') || undefined,
            }),
          );
        }}
      >
        <label className="block">
          <span className="text-xs font-medium">Interest</span>
          <select name="interestLevel" className={`${field} mt-1 block`}>
            {INTEREST.map((level) => (
              <option key={level}>{level}</option>
            ))}
          </select>
        </label>
        <label className="block flex-1">
          <span className="text-xs font-medium">Feedback</span>
          <input
            name="feedback"
            className={`${field} mt-1 block w-full`}
            placeholder="What did they say?"
          />
        </label>
        <Button type="submit" disabled={busy}>
          Save outcome
        </Button>
        <Button variant="ghost" onClick={() => setMode('none')}>
          Cancel
        </Button>
        {error && <ErrorNote message={error} />}
      </form>
    );
  }

  if (mode === 'reschedule') {
    return (
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void run(() =>
            rescheduleVisit(
              visit.id,
              toIso(String(form.get('scheduledAt'))),
              String(form.get('reason') || '') || undefined,
            ),
          );
        }}
      >
        <input
          type="datetime-local"
          name="scheduledAt"
          required
          defaultValue={defaultSlot()}
          className={field}
        />
        <input name="reason" className={`${field} flex-1`} placeholder="Reason (optional)" />
        <Button type="submit" disabled={busy}>
          Move visit
        </Button>
        <Button variant="ghost" onClick={() => setMode('none')}>
          Cancel
        </Button>
        {error && <ErrorNote message={error} />}
      </form>
    );
  }

  const canReschedule = visit.status === 'PROPOSED' || visit.status === 'CONFIRMED';

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {visit.allowedTransitions.map((to) =>
        to === 'COMPLETED' ? (
          <Button key={to} onClick={() => setMode('complete')} disabled={busy}>
            Record outcome
          </Button>
        ) : (
          <Button
            key={to}
            variant={to === 'CANCELLED' || to === 'NO_SHOW' ? 'danger' : 'primary'}
            disabled={busy}
            onClick={() => void run(() => transitionVisit(visit.id, to))}
          >
            {VISIT_ACTIONS[to]}
          </Button>
        ),
      )}
      {canReschedule && (
        <Button variant="ghost" onClick={() => setMode('reschedule')} disabled={busy}>
          Reschedule
        </Button>
      )}
      {error && <ErrorNote message={error} />}
    </div>
  );
}

export function VisitsPage({ user }: { user: AuthUser }) {
  const [visits, setVisits] = useState<SiteVisit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => {
    try {
      setVisits(await fetchVisits());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load visits');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isPast = (v: SiteVisit) =>
    v.status === 'COMPLETED' || v.status === 'CANCELLED' || v.status === 'NO_SHOW';
  const shown = visits?.filter((v) => showPast || !isPast(v));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Site visits{shown && ` · ${shown.length}`}
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showPast}
            onChange={(e) => setShowPast(e.target.checked)}
          />
          Include concluded
        </label>
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {shown?.length === 0 && (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
          {user.role === 'BROKER'
            ? 'No visits scheduled. Propose one from a requirement’s matches.'
            : 'No visits scheduled.'}
        </p>
      )}

      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {shown?.map((visit) => (
          <li key={visit.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{visit.propertyTitle}</p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  {new Date(visit.scheduledAt).toLocaleString()} · {visit.clientName} with{' '}
                  {visit.brokerName}
                </p>
                {visit.notes && (
                  <p className="mt-1 text-xs italic text-slate-500 dark:text-slate-400">
                    {visit.notes}
                  </p>
                )}
                {visit.status === 'COMPLETED' && (
                  <p className="mt-1 text-sm">
                    <span className="font-medium">{visit.interestLevel}</span>
                    {visit.feedback ? ` — ${visit.feedback}` : ''}
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[visit.status]}`}
              >
                {VISIT_LABELS[visit.status]}
              </span>
            </div>
            <VisitActions visit={visit} onDone={() => void load()} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
