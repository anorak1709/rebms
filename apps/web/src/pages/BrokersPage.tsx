import type {
  BrokerProfileDetail,
  BrokerSummaryForAdmin,
  Locality,
  PropertyType,
} from '@rebms/shared';
import { PropertyType as PropertyTypeEnum } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorNote } from '../components/ui';
import { fetchBroker, fetchBrokers, setLicenceVerified, updateBrokerConfig } from '../lib/brokers';
import { fetchLocalities } from '../lib/properties';

/** FR-04. Territory and category are native multi-selects — no picker library. */
function BrokerConfig({
  broker,
  localities,
  onChanged,
  onBack,
}: {
  broker: BrokerProfileDetail;
  localities: Locality[];
  onChanged: () => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await updateBrokerConfig(broker.id, {
        localityIds: form.getAll('localityIds').map(String),
        categories: form.getAll('categories').map((c) => String(c) as PropertyType),
        maxActiveLeads: Number(form.get('maxActiveLeads')),
        isAcceptingLeads: form.get('isAcceptingLeads') === 'on',
        firmName: String(form.get('firmName') || '') || null,
      });
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  async function toggleLicence() {
    setBusy(true);
    try {
      await setLicenceVerified(broker.id, broker.licenceVerifiedAt === null);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  const input =
    'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900';

  return (
    <Card>
      <button
        type="button"
        onClick={onBack}
        className="text-sm text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
      >
        ← Back to brokers
      </button>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{broker.fullName}</h2>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {broker.licenceNumber} · {broker.licenceState} · {broker.activeLeadCount}/
            {broker.maxActiveLeads} leads
          </p>
        </div>
        <Button
          variant={broker.licenceVerifiedAt ? 'danger' : 'primary'}
          onClick={() => void toggleLicence()}
          disabled={busy}
        >
          {broker.licenceVerifiedAt ? 'Withdraw licence verification' : 'Verify RERA licence'}
        </Button>
      </div>

      {!broker.licenceVerifiedAt && (
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          No leads are routed to this broker until the licence is verified.
        </p>
      )}

      <form className="mt-6 space-y-4" onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Territories</span>
            <select
              name="localityIds"
              multiple
              size={8}
              defaultValue={broker.territories.map((t) => t.id)}
              className={input}
            >
              {localities.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}, {l.city}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Categories</span>
            <select
              name="categories"
              multiple
              size={8}
              defaultValue={broker.categories}
              className={input}
            >
              {PropertyTypeEnum.options.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              Select none to handle every category.
            </span>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">Firm name</span>
            <input name="firmName" defaultValue={broker.firmName ?? ''} className={input} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Max active leads</span>
            <input
              name="maxActiveLeads"
              type="number"
              min="0"
              defaultValue={broker.maxActiveLeads}
              className={input}
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isAcceptingLeads" defaultChecked={broker.isAcceptingLeads} />
          Accepting new leads
        </label>

        {error && <ErrorNote message={error} />}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save configuration'}
        </Button>
      </form>
    </Card>
  );
}

export function BrokersPage() {
  const [brokers, setBrokers] = useState<BrokerSummaryForAdmin[] | null>(null);
  const [localities, setLocalities] = useState<Locality[]>([]);
  const [selected, setSelected] = useState<BrokerProfileDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBrokers(await fetchBrokers());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load brokers');
    }
  }, []);

  useEffect(() => {
    void load();
    void fetchLocalities()
      .then(setLocalities)
      .catch(() => setLocalities([]));
  }, [load]);

  const open = async (id: string) => setSelected(await fetchBroker(id));

  if (selected) {
    return (
      <BrokerConfig
        broker={selected}
        localities={localities}
        onChanged={async () => {
          setSelected(await fetchBroker(selected.id));
          void load();
        }}
        onBack={() => setSelected(null)}
      />
    );
  }

  return (
    <Card>
      <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Brokers{brokers && ` · ${brokers.length}`}
      </h2>
      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
        {brokers?.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => void open(b.id)}
              className="flex w-full flex-wrap items-center justify-between gap-3 py-4 text-left hover:opacity-80"
            >
              <span>
                <span className="block font-medium">{b.fullName}</span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {b.licenceNumber} · {b.territoryCount} territor
                  {b.territoryCount === 1 ? 'y' : 'ies'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-4 text-sm">
                <span className="tabular-nums text-slate-600 dark:text-slate-400">
                  {b.activeLeadCount}/{b.maxActiveLeads}
                </span>
                <span
                  className={
                    b.licenceVerifiedAt
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {b.licenceVerifiedAt ? 'Verified' : 'Unverified'}
                </span>
                {!b.isAcceptingLeads && <span className="text-slate-500">Paused</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
