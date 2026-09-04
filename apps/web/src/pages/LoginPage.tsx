import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { LANGUAGES, useI18n } from '../i18n';
import { hostedAuth } from '../lib/supabase';
import {
  AnimatedNumber,
  Button,
  ErrorNote,
  Field,
  RoleBadge,
  fieldClass,
} from '../components/ui';
import { SPRING, listContainer, listItem } from '../lib/motion';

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
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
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
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING}
          className="mx-auto w-full max-w-sm"
        >
          {children}
        </motion.div>
      </div>

      {/* The brand panel. Drifting aurora over the gradient, so the first
          screen of the product is the one that states the identity. */}
      <aside className="brand-gradient relative hidden overflow-hidden lg:block">
        <div
          aria-hidden="true"
          className="animate-aurora absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-cyan-300/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-aurora absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-fuchsia-400/30 blur-3xl [animation-delay:-9s]"
        />
        <div className="relative flex h-full flex-col justify-between p-14 text-white">
          <p className="flex items-center gap-2.5 font-mono text-2xs uppercase tracking-widest text-white/70">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-white/15 font-display text-xs font-extrabold backdrop-blur">
              R
            </span>
            Real estate cum broker management
          </p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING, delay: 0.1 }}
            className="flex flex-col gap-5"
          >
            <h2 className="max-w-lg font-display text-4xl font-extrabold leading-[1.1] tracking-tight">
              {t('auth.pitch')}
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-white/75">{t('auth.subPitch')}</p>
          </motion.div>
          <motion.dl
            variants={listContainer}
            initial="hidden"
            animate="show"
            className="grid grid-cols-3 gap-6 border-t border-white/20 pt-8"
          >
            {[
              [122193, 'listings indexed', (v: number) => v.toLocaleString('en-IN')],
              [49, 'search p95', (v: number) => `${Math.round(v)} ms`],
              [14, 'requirements', (v: number) => String(Math.round(v))],
            ].map(([value, label, format]) => (
              <motion.div key={label as string} variants={listItem}>
                <dt className="font-display text-2xl font-extrabold tracking-tight">
                  <AnimatedNumber
                    value={value as number}
                    format={format as (value: number) => string}
                  />
                </dt>
                <dd className="mt-1 text-2xs text-white/65">{label as string}</dd>
              </motion.div>
            ))}
          </motion.dl>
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
      <h1 className="font-display text-4xl font-extrabold tracking-tight">{t('auth.signIn')}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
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
        <Button type="submit" disabled={busy} icon={ArrowRight} className="w-full">
          {busy ? 'Signing in…' : t('auth.signIn')}
        </Button>
      </form>

      <div className="mt-10">
        <h2 className="text-2xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Seeded accounts
        </h2>
        <motion.ul
          variants={listContainer}
          initial="hidden"
          animate="show"
          className="mt-3 flex flex-col gap-1.5"
        >
          {DEMO_ACCOUNTS.map((account) => (
            <motion.li
              key={account.email}
              variants={listItem}
              className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5 shadow-soft transition-all hover:border-emerald-300 hover:shadow-lift dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <RoleBadge role={account.role} />
                <span className="truncate font-mono text-2xs text-slate-600 dark:text-slate-400">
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
            </motion.li>
          ))}
        </motion.ul>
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
        <h1 className="text-2xl font-semibold tracking-tight">Confirm your email</h1>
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
      <h1 className="text-2xl font-semibold tracking-tight">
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
