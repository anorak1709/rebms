import type { UserRole } from '@rebms/shared';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { Button, ErrorNote, Field, fieldClass } from '../components/ui';

type SignUpRole = Extract<UserRole, 'OWNER' | 'BROKER' | 'CLIENT'>;

const ROLES: { id: SignUpRole; label: string; blurb: string }[] = [
  { id: 'OWNER', label: 'Property owner', blurb: 'List a property and track who is interested.' },
  {
    id: 'CLIENT',
    label: 'Looking to buy or rent',
    blurb: 'Register what you want and get matched.',
  },
  { id: 'BROKER', label: 'Broker', blurb: 'Take assigned leads and earn brokerage on closures.' },
];

/**
 * The step between a verified email address and an account.
 *
 * The provider knows who signed in; it does not know whether they are an owner,
 * a client or a broker, and a broker cannot exist without a licence on file
 * (FR-04). Administrators are deliberately not on this list — the API refuses
 * that role here, so nobody can promote themselves by signing up.
 */
export function RegisterPage({ email }: { email: string }) {
  const { completeRegistration, signOut } = useAuth();
  const [role, setRole] = useState<SignUpRole>('CLIENT');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-6 py-12">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">
        One step left
      </p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Finish setting up</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        <span className="font-semibold text-slate-800 dark:text-slate-200">{email}</span> is
        verified. Tell us how you will be using REBMS.
      </p>

      <form
        className="mt-8 flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setBusy(true);
          setError(null);
          completeRegistration({
            fullName: String(form.get('fullName')),
            role,
            phone: String(form.get('phone') || '') || undefined,
            licenceNumber: String(form.get('licenceNumber') || '') || undefined,
            licenceState: String(form.get('licenceState') || '') || undefined,
            firmName: String(form.get('firmName') || '') || undefined,
          })
            .catch((caught: unknown) =>
              setError(caught instanceof Error ? caught.message : 'Registration was refused'),
            )
            .finally(() => setBusy(false));
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            I am
          </legend>
          {ROLES.map((option) => (
            <label
              key={option.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                role === option.id
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
              }`}
            >
              <input
                type="radio"
                name="role"
                value={option.id}
                checked={role === option.id}
                onChange={() => setRole(option.id)}
                className="mt-1"
              />
              <span>
                <span className="block text-sm font-semibold">{option.label}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {option.blurb}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        <Field label="Full name">
          <input name="fullName" required minLength={2} className={`${fieldClass} w-full`} />
        </Field>

        <Field label="Phone" hint="Optional for now — mobile verification is not live yet.">
          <input name="phone" type="tel" className={`${fieldClass} w-full`} />
        </Field>

        {role === 'BROKER' && (
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              An administrator confirms your RERA licence before any lead is routed to you.
            </p>
            <Field label="RERA licence number">
              <input name="licenceNumber" required className={`${fieldClass} w-full`} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Issuing state" hint="Two-letter code, e.g. MH.">
                <input
                  name="licenceState"
                  required
                  maxLength={3}
                  placeholder="MH"
                  className={`${fieldClass} w-full uppercase`}
                />
              </Field>
              <Field label="Firm name">
                <input name="firmName" className={`${fieldClass} w-full`} />
              </Field>
            </div>
          </div>
        )}

        {error && <ErrorNote message={error} />}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create my account'}
          </Button>
          <Button variant="quiet" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </form>
    </main>
  );
}
