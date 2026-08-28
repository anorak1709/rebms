import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Button, ErrorNote, RoleBadge } from '../components/ui';

/** The seeded accounts, so the demo does not require remembering addresses. */
const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@rebms.dev', name: 'Aarti Deshmukh' },
  { role: 'BROKER', email: 'broker@rebms.dev', name: 'Rohit Kulkarni' },
  { role: 'OWNER', email: 'owner@rebms.dev', name: 'Sunita Iyer' },
  { role: 'CLIENT', email: 'client@rebms.dev', name: 'Imran Sheikh' },
];

export function LoginPage() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('admin@rebms.dev');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(address: string) {
    setBusy(true);
    setError(null);
    try {
      await signIn(address);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign in failed');
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-16">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
        REBMS
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        This build issues its own tokens so the stack runs without a Supabase project. Pick a seeded
        account, or type any seeded address.
      </p>

      <form
        className="mt-8 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(email);
        }}
      >
        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        {error && <ErrorNote message={error} />}
        <Button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-10">
        <h2 className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Seeded accounts
        </h2>
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email} className="flex items-center justify-between gap-3 py-2">
              <span className="flex items-center gap-3">
                <RoleBadge role={account.role} />
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                  {account.email}
                </span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit(account.email)}
                className="text-sm font-medium text-slate-700 underline-offset-4 hover:underline disabled:opacity-50 dark:text-slate-300"
              >
                Use
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
