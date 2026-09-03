import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { LANGUAGES, useI18n } from '../i18n';
import { hostedAuth } from '../lib/supabase';
import { Button, ErrorNote, Field, RoleBadge, fieldClass } from '../components/ui';

/** The seeded accounts, so the local demo does not require remembering addresses. */
const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@rebms.dev', name: 'Aarti Deshmukh' },
  { role: 'BROKER', email: 'broker@rebms.dev', name: 'Rohit Kulkarni' },
  { role: 'OWNER', email: 'owner@rebms.dev', name: 'Sunita Iyer' },
  { role: 'CLIENT', email: 'client@rebms.dev', name: 'Imran Sheikh' },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { t, language, setLanguage } = useI18n();
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative flex flex-col justify-center px-6 py-12 sm:px-12">
        <label className="absolute right-6 top-6">
          <span className="sr-only">{t('common.language')}</span>
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value as typeof language)}
            className={`${fieldClass} py-1.5 text-xs`}
          >
            {LANGUAGES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="mx-auto w-full max-w-sm">{children}</div>
      </div>

      {/* A property portal should look like one before you are let in. */}
      <aside className="relative hidden overflow-hidden bg-emerald-900 lg:block">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #74c5a4 0, transparent 45%), radial-gradient(circle at 80% 70%, #0f7a5c 0, transparent 50%)',
          }}
        />
        <div className="relative flex h-full flex-col justify-end gap-4 p-12 text-emerald-50">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-300">
            Real estate cum broker management
          </p>
          <p className="max-w-md text-2xl font-bold leading-snug tracking-tight">
            {t('auth.pitch')}
          </p>
          <p className="max-w-md text-sm text-emerald-200">{t('auth.subPitch')}</p>
        </div>
      </aside>
    </main>
  );
}

/** The local issuer: pick a seeded identity, no credential involved. */
function DemoSignIn() {
  const { t } = useI18n();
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
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">{t('auth.signIn')}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        No identity provider is configured, so this build issues its own tokens. Pick a seeded
        account.
      </p>

      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(email);
        }}
      >
        <Field label={t('auth.email')}>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            className={`${fieldClass} w-full`}
          />
        </Field>
        {error && <ErrorNote message={error} />}
        <Button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : t('auth.signIn')}
        </Button>
      </form>

      <div className="mt-10">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
              <Button
                variant="quiet"
                size="sm"
                disabled={busy}
                onClick={() => void submit(account.email)}
              >
                Use
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** The hosted provider: a real credential, and a real confirmation step. */
function HostedSignIn() {
  const { t } = useI18n();
  const { signIn, signUp, resendConfirmation } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [awaitingEmail, setAwaitingEmail] = useState(false);
  const [resent, setResent] = useState(false);

  if (awaitingEmail) {
    return (
      <>
        <h1 className="text-2xl font-extrabold tracking-tight">Confirm your email</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          We sent a link to{' '}
          <span className="font-semibold text-slate-800 dark:text-slate-200">{email}</span>. Open it
          to verify the address, and you will come straight back here to finish setting up your
          account.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Button
            variant="ghost"
            disabled={busy || resent}
            onClick={() => {
              setBusy(true);
              setError(null);
              resendConfirmation(email)
                .then(() => setResent(true))
                .catch((caught: unknown) =>
                  setError(caught instanceof Error ? caught.message : 'Could not resend'),
                )
                .finally(() => setBusy(false));
            }}
          >
            {resent ? 'Link sent again' : 'Send the link again'}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setAwaitingEmail(false);
              setMode('in');
            }}
          >
            Use a different address
          </Button>
          {error && <ErrorNote message={error} />}
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">
        {mode === 'in' ? t('auth.signIn') : t('auth.createAccount')}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {mode === 'in'
          ? 'Use the email and password you registered with.'
          : 'You will confirm your email address before the account becomes active.'}
      </p>

      <form
        className="mt-8 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(null);
          const run =
            mode === 'in'
              ? signIn(email, password).then(() => undefined)
              : signUp(email, password).then(({ needsEmailConfirmation }) => {
                  if (needsEmailConfirmation) setAwaitingEmail(true);
                });
          run
            .catch((caught: unknown) =>
              setError(caught instanceof Error ? caught.message : 'That did not work'),
            )
            .finally(() => setBusy(false));
        }}
      >
        <Field label={t('auth.email')}>
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            placeholder="you@example.com"
            className={`${fieldClass} w-full`}
          />
        </Field>
        <Field label="Password" hint={mode === 'up' ? 'At least eight characters.' : undefined}>
          <input
            type="password"
            required
            minLength={mode === 'up' ? 8 : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            className={`${fieldClass} w-full`}
          />
        </Field>
        {error && <ErrorNote message={error} />}
        <Button type="submit" disabled={busy}>
          {busy ? 'Working…' : mode === 'in' ? t('auth.signIn') : t('auth.createAccount')}
        </Button>
      </form>

      <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
        {mode === 'in' ? t('auth.noAccount') : t('auth.haveAccount')}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'in' ? 'up' : 'in');
            setError(null);
          }}
          className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
        >
          {mode === 'in' ? t('auth.createOne') : t('auth.signInInstead')}
        </button>
      </p>
    </>
  );
}

export function LoginPage() {
  return <Shell>{hostedAuth ? <HostedSignIn /> : <DemoSignIn />}</Shell>;
}
