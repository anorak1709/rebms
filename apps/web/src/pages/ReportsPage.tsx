import type {
  BrokerPerformanceRow,
  LocalityPerformanceRow,
  PipelineSummary,
  ReportRange,
} from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button, Card, ErrorNote, fieldClass } from '../components/ui';
import {
  downloadReportCsv,
  fetchBrokerReport,
  fetchLocalityReport,
  fetchPipelineSummary,
  formatRupees,
} from '../lib/finance';
import { formatPrice } from '../lib/properties';

/** Legible on both themes, so the charts need no theme plumbing of their own. */
const AXIS = '#94a3b8';
const MONEY = '#059669';
const COUNT = '#0284c7';
const TOOLTIP = {
  background: '#0f172a',
  border: 'none',
  borderRadius: '0.5rem',
  color: '#f1f5f9',
  fontSize: '0.8125rem',
};

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

/** Null denominators stay null all the way to the screen rather than becoming 0. */
const percent = (ratio: number | null) => (ratio === null ? '—' : `${(ratio * 100).toFixed(1)}%`);

function PipelineChart({ summary }: { summary: PipelineSummary }) {
  const stages = [
    { stage: 'Leads', value: summary.leads },
    { stage: 'Assigned', value: summary.leadsAssigned },
    { stage: 'Visits set', value: summary.visitsScheduled },
    { stage: 'Visited', value: summary.visitsCompleted },
    { stage: 'Offers', value: summary.offers },
    { stage: 'Closed', value: summary.dealsClosed },
  ];

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={stages} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} stroke={AXIS} strokeOpacity={0.2} />
        <XAxis type="number" stroke={AXIS} fontSize={12} allowDecimals={false} />
        <YAxis type="category" dataKey="stage" stroke={AXIS} fontSize={12} width={72} />
        <Tooltip contentStyle={TOOLTIP} cursor={{ fill: AXIS, fillOpacity: 0.1 }} />
        <Bar dataKey="value" name="Count" radius={[0, 4, 4, 0]}>
          {stages.map((stage, index) => (
            // The funnel narrows to the one stage that earns anything.
            <Cell key={stage.stage} fill={index === stages.length - 1 ? MONEY : COUNT} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function BrokerChart({ rows }: { rows: BrokerPerformanceRow[] }) {
  const data = rows.map((row) => ({
    name: row.brokerName,
    earnings: Number(row.brokerEarnings),
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ left: 8, right: 16 }}>
        <CartesianGrid vertical={false} stroke={AXIS} strokeOpacity={0.2} />
        <XAxis dataKey="name" stroke={AXIS} fontSize={12} interval={0} />
        <YAxis stroke={AXIS} fontSize={12} tickFormatter={(value) => formatPrice(String(value))} />
        <Tooltip
          contentStyle={TOOLTIP}
          cursor={{ fill: AXIS, fillOpacity: 0.1 }}
          formatter={(value) => formatRupees(String(value))}
        />
        <Bar dataKey="earnings" name="Broker earnings" fill={MONEY} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** FR-13. Administrative only — every route behind it is @Roles('ADMIN'). */
export function ReportsPage() {
  const [range, setRange] = useState<ReportRange>({});
  const [summary, setSummary] = useState<PipelineSummary | null>(null);
  const [brokers, setBrokers] = useState<BrokerPerformanceRow[]>([]);
  const [localities, setLocalities] = useState<LocalityPerformanceRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (applied: ReportRange) => {
    try {
      const [nextSummary, nextBrokers, nextLocalities] = await Promise.all([
        fetchPipelineSummary(applied),
        fetchBrokerReport(applied),
        fetchLocalityReport(applied),
      ]);
      setSummary(nextSummary);
      setBrokers(nextBrokers);
      setLocalities(nextLocalities);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the reports');
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [load, range]);

  return (
    <div className="space-y-6">
      <Card>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setRange({
              from: String(form.get('from') || '') || undefined,
              to: String(form.get('to') || '') || undefined,
            });
          }}
        >
          <label className="block">
            <span className="text-xs font-medium">From</span>
            <input
              type="date"
              name="from"
              defaultValue={range.from}
              className={`${fieldClass} mt-1 block`}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium">To</span>
            <input
              type="date"
              name="to"
              defaultValue={range.to}
              className={`${fieldClass} mt-1 block`}
            />
          </label>
          <Button type="submit">Apply</Button>
          {(range.from || range.to) && (
            <Button variant="ghost" onClick={() => setRange({})}>
              All time
            </Button>
          )}
        </form>
        {error && (
          <div className="mt-4">
            <ErrorNote message={error} />
          </div>
        )}
      </Card>

      {summary && (
        <Card>
          <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Pipeline
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Leads"
              value={String(summary.leads)}
              hint={`${summary.leadsAssigned} assigned`}
            />
            <Metric label="Deals closed" value={String(summary.dealsClosed)} />
            <Metric label="Gross value" value={formatPrice(summary.grossDealValue)} />
            <Metric
              label="Commission"
              value={formatPrice(summary.commissionCollected)}
              hint={`${formatPrice(summary.commissionBilled)} billed`}
            />
            <Metric label="Lead → visit" value={percent(summary.leadToVisitRatio)} />
            <Metric label="Visit → deal" value={percent(summary.visitToDealRatio)} />
            <Metric
              label="Days to close"
              value={
                summary.averageDaysToClose === null ? '—' : summary.averageDaysToClose.toFixed(1)
              }
              hint="average"
            />
            <Metric label="Offers" value={String(summary.offers)} />
          </div>
          <div className="mt-6">
            <PipelineChart summary={summary} />
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            By broker
          </h2>
          <Button variant="ghost" onClick={() => void downloadReportCsv('brokers', range)}>
            Export CSV
          </Button>
        </div>

        {brokers.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No broker activity in this period.
          </p>
        ) : (
          <>
            <div className="mt-4">
              <BrokerChart rows={brokers} />
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Broker</th>
                    <th className="py-2 pr-4 text-right font-medium">Leads</th>
                    <th className="py-2 pr-4 text-right font-medium">Visits</th>
                    <th className="py-2 pr-4 text-right font-medium">Closed</th>
                    <th className="py-2 pr-4 text-right font-medium">Gross</th>
                    <th className="py-2 text-right font-medium">Earnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {brokers.map((row) => (
                    <tr key={row.brokerProfileId}>
                      <td className="py-2 pr-4">{row.brokerName}</td>
                      <td className="py-2 pr-4 text-right">{row.leads}</td>
                      <td className="py-2 pr-4 text-right">{row.visitsCompleted}</td>
                      <td className="py-2 pr-4 text-right">{row.dealsClosed}</td>
                      <td className="py-2 pr-4 text-right">{formatPrice(row.grossDealValue)}</td>
                      <td className="py-2 text-right font-medium">
                        {formatPrice(row.brokerEarnings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            By locality
          </h2>
          <Button variant="ghost" onClick={() => void downloadReportCsv('localities', range)}>
            Export CSV
          </Button>
        </div>

        {localities.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            No locality activity in this period.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-4 font-medium">Locality</th>
                  <th className="py-2 pr-4 font-medium">City</th>
                  <th className="py-2 pr-4 text-right font-medium">Listings</th>
                  <th className="py-2 pr-4 text-right font-medium">Closed</th>
                  <th className="py-2 text-right font-medium">Gross</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {localities.map((row) => (
                  <tr key={row.localityId}>
                    <td className="py-2 pr-4">{row.localityName}</td>
                    <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{row.city}</td>
                    <td className="py-2 pr-4 text-right">{row.listings}</td>
                    <td className="py-2 pr-4 text-right">{row.dealsClosed}</td>
                    <td className="py-2 text-right font-medium">
                      {formatPrice(row.grossDealValue)}
                    </td>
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
