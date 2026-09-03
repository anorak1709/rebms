import type { AuthUser, RequirementMatch } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { fetchMatches, refreshMatches } from '../lib/brokers';
import { formatPrice } from '../lib/properties';
import { defaultSlot, proposeVisit, toIso } from '../lib/visits';
import { Button, ErrorNote } from './ui';

/** FR-07 made visible: ranked inventory for one requirement, with the reasons. */
export function MatchesPanel({
  requirementId,
  canProposeVisit,
  user,
}: {
  requirementId: string;
  canProposeVisit: boolean;
  user: AuthUser;
}) {
  const [matches, setMatches] = useState<RequirementMatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const [booked, setBooked] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      setMatches(await fetchMatches(requirementId));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load matches');
    }
  }, [requirementId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function recompute() {
    setBusy(true);
    try {
      setMatches(await refreshMatches(requirementId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh');
    } finally {
      setBusy(false);
    }
  }

  async function book(propertyId: string, scheduledAt: string) {
    setBusy(true);
    setError(null);
    try {
      const visit = await proposeVisit({
        propertyId,
        requirementId,
        scheduledAt: toIso(scheduledAt),
      });
      setBooked((prior) => ({ ...prior, [propertyId]: visit.scheduledAt }));
      setBooking(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not propose the visit');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-md bg-slate-50 p-3 dark:bg-slate-900/40">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Matches{matches && ` · ${matches.length}`}
        </h4>
        <button
          type="button"
          onClick={() => void recompute()}
          disabled={busy}
          className="text-xs text-slate-600 underline-offset-4 hover:underline disabled:opacity-50 dark:text-slate-400"
        >
          {busy ? 'Working…' : 'Recompute'}
        </button>
      </div>

      {error && (
        <div className="mt-2">
          <ErrorNote message={error} />
        </div>
      )}

      {matches?.length === 0 && (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Nothing in inventory fits this brief yet.
        </p>
      )}

      <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
        {matches?.slice(0, 10).map((match) => (
          <li key={match.id} className="py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="min-w-0">
                <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-700">
                  {match.score}
                </span>
                <span className="text-sm font-medium">{match.property.title}</span>
              </span>
              <span className="shrink-0 text-sm tabular-nums">
                {formatPrice(match.property.expectedPrice)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {match.property.locality.name}, {match.property.locality.city} ·{' '}
              {match.reasons.join(' · ')}
            </p>

            {booked[match.property.id] ? (
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                Visit proposed for {new Date(booked[match.property.id]!).toLocaleString()}
              </p>
            ) : (
              canProposeVisit &&
              (booking === match.property.id ? (
                <form
                  className="mt-2 flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const when = new FormData(event.currentTarget).get('scheduledAt');
                    void book(match.property.id, String(when));
                  }}
                >
                  {/* Native picker — no date library. */}
                  <input
                    type="datetime-local"
                    name="scheduledAt"
                    required
                    defaultValue={defaultSlot()}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                  <Button type="submit" disabled={busy}>
                    Propose visit
                  </Button>
                  <Button variant="ghost" onClick={() => setBooking(null)}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setBooking(match.property.id)}
                  className="mt-1 text-xs text-slate-700 underline-offset-4 hover:underline dark:text-slate-300"
                >
                  Propose a visit
                </button>
              ))
            )}
          </li>
        ))}
      </ul>

      {user.role === 'CLIENT' && matches && matches.length > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Your broker arranges viewings — ask them about anything here.
        </p>
      )}
    </div>
  );
}
