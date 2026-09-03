import type { AuthUser, BrokerSummaryForAdmin, Locality, RequirementDetail } from '@rebms/shared';
import { ListingType, PropertyType } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { MatchesPanel } from '../components/MatchesPanel';
import { Button, Card, ErrorNote } from '../components/ui';
import {
  assignRequirement,
  createRequirement,
  fetchBrokers,
  fetchRequirements,
  rerouteRequirement,
} from '../lib/brokers';
import { fetchLocalities, formatPrice } from '../lib/properties';

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900';

function NewRequirement({
  localities,
  onCreated,
}: {
  localities: Locality[];
  onCreated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<RequirementDetail | null>(null);

  if (!open) {
    return (
      <div className="mt-4">
        <Button onClick={() => setOpen(true)}>Record a requirement</Button>
        {outcome && (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            {outcome.assignedBrokerName
              ? `Assigned to ${outcome.assignedBrokerName}.`
              : `Not assigned yet — ${outcome.routingNote ?? 'no eligible broker'}.`}
          </p>
        )}
      </div>
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const num = (name: string) => {
      const raw = String(form.get(name) ?? '');
      return raw === '' ? undefined : Number(raw);
    };
    setBusy(true);
    setError(null);
    try {
      const created = await createRequirement({
        listingType: String(form.get('listingType')) as never,
        propertyType: (String(form.get('propertyType')) || undefined) as never,
        budgetMax: Number(form.get('budgetMax')),
        budgetMin: num('budgetMin'),
        bhkMin: num('bhkMin'),
        bhkMax: num('bhkMax'),
        loanRequired: form.get('loanRequired') === 'on',
        notes: String(form.get('notes') || '') || undefined,
        localityIds: form.getAll('localityIds').map(String),
      });
      setOutcome(created);
      setOpen(false);
      onCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the requirement');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-4 space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800"
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">Looking to</span>
          <select name="listingType" className={inputClass} defaultValue="SALE">
            {ListingType.options.map((o) => (
              <option key={o} value={o}>
                {o === 'SALE' ? 'Buy' : 'Rent'}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Property type</span>
          <select name="propertyType" className={inputClass} defaultValue="">
            <option value="">Any</option>
            {PropertyType.options.map((o) => (
              <option key={o} value={o}>
                {o.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <label className="block">
          <span className="text-sm font-medium">BHK min</span>
          <input name="bhkMin" type="number" min="0" className={inputClass} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">BHK max</span>
          <input name="bhkMax" type="number" min="0" className={inputClass} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Budget min (₹)</span>
          <input name="budgetMin" type="number" min="1" className={inputClass} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Budget max (₹)</span>
          <input name="budgetMax" type="number" min="1" required className={inputClass} />
        </label>
      </div>

      <label className="block">
        <span className="text-sm font-medium">Preferred localities</span>
        <select name="localityIds" multiple size={6} className={inputClass}>
          {localities.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}, {l.city}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="text-sm font-medium">Notes</span>
        <textarea name="notes" rows={2} className={inputClass} />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="loanRequired" /> I will need a home loan
      </label>

      {error && <ErrorNote message={error} />}
      <div className="flex gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Submit requirement'}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function AssignControls({
  requirement,
  brokers,
  onChanged,
}: {
  requirement: RequirementDetail;
  brokers: BrokerSummaryForAdmin[];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setShowForm(false);
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That did not work');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      {!showForm ? (
        <div className="flex flex-wrap gap-3">
          <Button variant="ghost" onClick={() => setShowForm(true)} disabled={busy}>
            Reassign
          </Button>
          {!requirement.assignedBrokerProfileId && (
            <Button
              variant="ghost"
              onClick={() => void run(() => rerouteRequirement(requirement.id))}
              disabled={busy}
            >
              Retry routing
            </Button>
          )}
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run(() =>
              assignRequirement(
                requirement.id,
                String(form.get('brokerProfileId')),
                String(form.get('reason')),
              ),
            );
          }}
        >
          <label className="block">
            <span className="text-xs font-medium">Broker</span>
            <select name="brokerProfileId" className={`${inputClass} min-w-48`}>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.fullName} ({b.activeLeadCount}/{b.maxActiveLeads})
                  {b.licenceVerifiedAt ? '' : ' — unverified'}
                </option>
              ))}
            </select>
          </label>
          <label className="block flex-1">
            <span className="text-xs font-medium">Reason</span>
            <input
              name="reason"
              required
              minLength={3}
              className={inputClass}
              placeholder="Why this broker?"
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? 'Assigning…' : 'Assign'}
          </Button>
          <Button variant="ghost" onClick={() => setShowForm(false)}>
            Cancel
          </Button>
        </form>
      )}
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} />
        </div>
      )}
    </div>
  );
}

export function LeadsPage({ user }: { user: AuthUser }) {
  const [items, setItems] = useState<RequirementDetail[] | null>(null);
  const [brokers, setBrokers] = useState<BrokerSummaryForAdmin[]>([]);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await fetchRequirements(unassignedOnly)).items);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load requirements');
    }
  }, [unassignedOnly]);

  useEffect(() => {
    void load();
    void fetchLocalities()
      .then(setLocalities)
      .catch(() => setLocalities([]));
    if (user.role === 'ADMIN')
      void fetchBrokers()
        .then(setBrokers)
        .catch(() => setBrokers([]));
  }, [load, user.role]);

  const heading =
    user.role === 'BROKER' ? 'My leads' : user.role === 'CLIENT' ? 'My requirements' : 'Leads';

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {heading}
          {items && ` · ${items.length}`}
        </h2>
        {user.role === 'ADMIN' && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(event) => setUnassignedOnly(event.target.checked)}
            />
            Unassigned only
          </label>
        )}
      </div>

      {user.role === 'CLIENT' && (
        <NewRequirement localities={localities} onCreated={() => void load()} />
      )}

      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {items && items.length === 0 && (
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">Nothing here yet.</p>
      )}

      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {items?.map((r) => (
          <li key={r.id} className="py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {r.listingType === 'SALE' ? 'Buy' : 'Rent'}
                  {r.propertyType ? ` · ${r.propertyType.replace(/_/g, ' ')}` : ''}
                  {r.bhkMin !== null || r.bhkMax !== null
                    ? ` · ${r.bhkMin ?? '?'}–${r.bhkMax ?? '?'} BHK`
                    : ''}
                </p>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  {r.localities.map((l) => l.name).join(', ')} · up to {formatPrice(r.budgetMax)}
                  {r.loanRequired && ' · loan needed'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {r.clientName}
                  {/* Masked until the lead is formally assigned — security NFR. */}
                  {r.clientPhone ? ` · ${r.clientPhone}` : ' · contact hidden until assigned'}
                </p>
                {r.notes && (
                  <p className="mt-1 text-sm italic text-slate-600 dark:text-slate-400">
                    {r.notes}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right text-sm">
                <p className="font-medium">{r.assignedBrokerName ?? 'Unassigned'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{r.status}</p>
              </div>
            </div>

            {r.routingNote && !r.assignedBrokerProfileId && (
              <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                {r.routingNote}
              </p>
            )}

            {user.role === 'ADMIN' && (
              <AssignControls requirement={r} brokers={brokers} onChanged={() => void load()} />
            )}

            <button
              type="button"
              onClick={() => setExpanded(expanded === r.id ? null : r.id)}
              className="mt-2 text-sm text-slate-600 underline-offset-4 hover:underline dark:text-slate-400"
            >
              {expanded === r.id ? 'Hide matches' : 'Show matches'}
            </button>
            {expanded === r.id && (
              <MatchesPanel
                requirementId={r.id}
                user={user}
                // Only the broker holding the lead arranges viewings.
                canProposeVisit={user.role === 'BROKER' && r.assignedBrokerProfileId !== null}
              />
            )}

            {r.assignments.length > 1 && (
              <ul className="mt-2 space-y-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                {r.assignments.map((a) => (
                  <li key={a.id}>
                    {new Date(a.assignedAt).toLocaleDateString()} {a.assignedBy} → {a.brokerName}
                    {a.unassignedAt ? ' (ended)' : ''}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
