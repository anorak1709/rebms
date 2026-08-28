import { ReadinessReport } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card } from '../components/ui';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; report: ReadinessReport }
  | { kind: 'failed'; message: string };

const STATUS_STYLES: Record<ReadinessReport['status'], string> = {
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-400/20',
  degraded:
    'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-400/20',
  error:
    'bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-400/20',
};

export function StatusPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  const check = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      // A 503 still carries a readiness report, so parse the body either way.
      const response = await fetch('/api/health/ready');
      const parsed = ReadinessReport.safeParse(await response.json());
      setState(
        parsed.success
          ? { kind: 'ready', report: parsed.data }
          : {
              kind: 'failed',
              message: 'The API returned a payload this build does not understand.',
            },
      );
    } catch {
      setState({
        kind: 'failed',
        message: 'Could not reach the API. Is the api container running?',
      });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  return (
    <Card>
      <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Stack status
      </h2>

      {state.kind === 'loading' && (
        <p className="mt-4 text-slate-500 dark:text-slate-400">Checking…</p>
      )}
      {state.kind === 'failed' && (
        <p className="mt-4 font-medium text-rose-700 dark:text-rose-400">{state.message}</p>
      )}

      {state.kind === 'ready' && (
        <>
          <div className="mt-4 flex items-center justify-between gap-4">
            <span
              className={`rounded-full px-3 py-1 font-mono text-xs uppercase tracking-wider ring-1 ring-inset ${STATUS_STYLES[state.report.status]}`}
            >
              {state.report.status}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              v{state.report.version} · up {state.report.uptimeSeconds}s
            </span>
          </div>
          <dl className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {Object.entries(state.report.dependencies).map(([name, check]) => (
              <div key={name} className="flex items-baseline justify-between gap-4 py-3">
                <dt className="font-mono text-sm">{name}</dt>
                <dd className="flex items-center gap-3 text-sm">
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {check.latencyMs} ms
                  </span>
                  <span
                    className={
                      check.status === 'up'
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : 'font-medium text-rose-700 dark:text-rose-400'
                    }
                    title={check.detail}
                  >
                    {check.status}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <div className="mt-6">
        <Button onClick={() => void check()}>Check again</Button>
      </div>
    </Card>
  );
}
