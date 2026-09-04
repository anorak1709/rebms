import { ReadinessReport } from '@rebms/shared';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, StatusChip, type Tone } from '../components/ui';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; report: ReadinessReport }
  | { kind: 'failed'; message: string };

const READINESS_TONES: Record<ReadinessReport['status'], Tone> = {
  ok: 'positive',
  degraded: 'pending',
  error: 'negative',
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
      <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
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
            <StatusChip
              label={state.report.status.toUpperCase()}
              tone={READINESS_TONES[state.report.status]}
            />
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
