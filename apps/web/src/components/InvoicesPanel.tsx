import type { AuthUser, Deal, Invoice } from '@rebms/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { fetchDeals } from '../lib/deals';
import {
  disputeInvoice,
  fetchInvoices,
  formatRate,
  formatRupees,
  INVOICE_LABELS,
  INVOICE_TONES,
  markInvoicePaid,
  raiseInvoice,
} from '../lib/finance';
import { listContainer, listItem, panelVariants } from '../lib/motion';
import { Button, ErrorNote, StatusChip, fieldClass } from './ui';

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className={strong ? 'font-semibold' : ''}>{value}</dd>
    </div>
  );
}

/**
 * The invoice as a document rather than a row, because that is what it is.
 *
 * Every figure it was computed from is on the face of it — slab, rate, deal
 * value, both shares — so a broker disputing it can point at the line they
 * disagree with, and a paid invoice still explains itself a year later.
 */
function InvoiceDocument({ invoice }: { invoice: Invoice }) {
  return (
    <div className="printable rounded-xl border border-slate-200 bg-white p-8 text-sm shadow-soft dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <p className="flex items-center gap-2 font-mono text-2xs uppercase tracking-widest text-slate-500">
            <span className="brand-gradient grid h-6 w-6 place-items-center rounded-sm font-display text-2xs font-extrabold text-white">
              R
            </span>
            REBMS
          </p>
          <h3 className="mt-2 text-xl font-bold tracking-tight">Commission invoice</h3>
        </div>
        <div className="text-right">
          <p className="font-mono text-base font-semibold">{invoice.number}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Issued {new Date(invoice.issuedAt).toLocaleDateString()} · due{' '}
            {new Date(invoice.dueAt).toLocaleDateString()}
          </p>
          <span className="mt-2 inline-block">
            <StatusChip
              label={INVOICE_LABELS[invoice.status]}
              tone={INVOICE_TONES[invoice.status]}
            />
          </span>
        </div>
      </div>

      <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
        <Row label="Property" value={invoice.propertyTitle} />
        <Row label="Client" value={invoice.clientName} />
        <Row label="Broker" value={invoice.brokerName} />
        <Row label="Slab" value={invoice.slabName ?? '—'} />
      </dl>

      <dl className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
        <Row label="Deal value" value={formatRupees(invoice.dealValue)} />
        <Row
          label={`Commission at ${formatRate(invoice.rateBasisPoints)}`}
          value={formatRupees(invoice.totalCommission)}
          strong
        />
        <Row label="Firm share" value={formatRupees(invoice.firmShare)} />
        <Row label="Broker share" value={formatRupees(invoice.brokerShare)} />
      </dl>

      {invoice.paidAt && (
        <p className="mt-4 rounded-md bg-emerald-50 px-3 py-2 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          Paid {new Date(invoice.paidAt).toLocaleDateString()} · reference{' '}
          <span className="font-mono">{invoice.paymentReference}</span>
        </p>
      )}
      {/* A dispute that a later payment settled is history, not an open
          objection — it stays on the record but stops shouting. */}
      {invoice.disputeReason &&
        (invoice.status === 'DISPUTED' ? (
          <p className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <span className="font-medium">Disputed:</span> {invoice.disputeReason}
          </p>
        ) : (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Disputed earlier:</span> {invoice.disputeReason}
          </p>
        ))}
    </div>
  );
}

function InvoiceActions({
  invoice,
  user,
  onChanged,
}: {
  invoice: Invoice;
  user: AuthUser;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<'none' | 'pay' | 'dispute'>('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setMode('none');
      onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That was refused');
    } finally {
      setBusy(false);
    }
  }

  const open = invoice.status !== 'PAID' && invoice.status !== 'CANCELLED';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {mode === 'pay' && (
        <motion.form
          key="pay"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-4 flex flex-wrap items-end gap-2 print-hidden"
          onSubmit={(event) => {
            event.preventDefault();
            const reference = String(new FormData(event.currentTarget).get('paymentReference'));
            void run(() => markInvoicePaid(invoice.id, reference));
          }}
        >
          <label className="block flex-1">
            <span className="text-xs font-medium">Payment reference</span>
            <input
              name="paymentReference"
              required
              autoFocus
              placeholder="NEFT/2026/09/0042"
              className={`${fieldClass} mt-1 block w-full`}
            />
          </label>
          <Button type="submit" disabled={busy}>
            Mark paid
          </Button>
          <Button variant="ghost" onClick={() => setMode('none')}>
            Cancel
          </Button>
          {error && <ErrorNote message={error} />}
        </motion.form>
      )}

      {mode === 'dispute' && (
        <motion.form
          key="dispute"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-4 space-y-2 print-hidden"
          onSubmit={(event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get('reason'));
            void run(() => disputeInvoice(invoice.id, reason));
          }}
        >
          <label className="block">
            <span className="text-xs font-medium">What is wrong with this invoice?</span>
            <textarea
              name="reason"
              rows={3}
              required
              autoFocus
              placeholder="The finance team sees this, so name the figure you disagree with."
              className={`${fieldClass} mt-1 block w-full`}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              Raise dispute
            </Button>
            <Button variant="ghost" onClick={() => setMode('none')}>
              Cancel
            </Button>
          </div>
          {error && <ErrorNote message={error} />}
        </motion.form>
      )}

      {mode === 'none' && (
        <motion.div
          key="none"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="mt-4 flex flex-wrap gap-2 print-hidden"
        >
          <Button variant="ghost" onClick={() => window.print()}>
            Print / save as PDF
          </Button>
          {open && user.role === 'ADMIN' && (
            <Button onClick={() => setMode('pay')}>Mark paid</Button>
          )}
          {open && invoice.status !== 'DISPUTED' && (
            <Button variant="danger" onClick={() => setMode('dispute')}>
              Dispute
            </Button>
          )}
          {error && <ErrorNote message={error} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** FR-11. Closed deals are invoiceable exactly once. */
function RaiseInvoiceForm({ deals, onRaised }: { deals: Deal[]; onRaised: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (deals.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Every closed deal has been invoiced.
      </p>
    );
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setError(null);
        raiseInvoice(String(form.get('dealId')), Number(form.get('dueInDays')))
          .then(onRaised)
          .catch((caught: unknown) =>
            setError(caught instanceof Error ? caught.message : 'That invoice was refused'),
          )
          .finally(() => setBusy(false));
      }}
    >
      <label className="block flex-1">
        <span className="text-xs font-medium">Closed deal</span>
        <select name="dealId" className={`${fieldClass} mt-1 block w-full`}>
          {deals.map((deal) => (
            <option key={deal.id} value={deal.id}>
              {deal.propertyTitle} — {deal.clientName} — {formatRupees(deal.agreedAmount)}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs font-medium">Due in (days)</span>
        <input
          name="dueInDays"
          type="number"
          min={0}
          max={365}
          defaultValue={15}
          className={`${fieldClass} mt-1 block w-24`}
        />
      </label>
      <Button type="submit" disabled={busy}>
        {busy ? 'Raising…' : 'Raise invoice'}
      </Button>
      {error && <ErrorNote message={error} />}
    </form>
  );
}

export function InvoicesPanel({ user }: { user: AuthUser }) {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextInvoices, nextDeals] = await Promise.all([
        fetchInvoices(),
        user.role === 'ADMIN' ? fetchDeals() : Promise.resolve([]),
      ]);
      setInvoices(nextInvoices);
      setDeals(nextDeals);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load invoices');
    }
  }, [user.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = invoices?.find((invoice) => invoice.id === selectedId);

  const invoicedDealIds = new Set(invoices?.map((invoice) => invoice.dealId));
  const invoiceable = deals.filter(
    (deal) => deal.status === 'COMPLETED' && !invoicedDealIds.has(deal.id),
  );

  return (
    <AnimatePresence mode="wait" initial={false}>
      {selected ? (
        <motion.div
          key="detail"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
        >
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="print-hidden text-sm text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
          >
            ← All invoices
          </button>
          <div className="mt-3">
            <InvoiceDocument invoice={selected} />
          </div>
          <InvoiceActions invoice={selected} user={user} onChanged={() => void load()} />
        </motion.div>
      ) : (
        <motion.div
          key="list"
          variants={panelVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="space-y-6"
        >
          {user.role === 'ADMIN' && invoices && (
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Raise an invoice
              </h2>
              <div className="mt-3">
                <RaiseInvoiceForm deals={invoiceable} onRaised={() => void load()} />
              </div>
            </div>
          )}

          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Invoices{invoices && ` · ${invoices.length}`}
            </h2>

            {error && (
              <div className="mt-4">
                <ErrorNote message={error} />
              </div>
            )}

            {invoices?.length === 0 && (
              <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
                No invoices yet. Commission is billed once a deal closes.
              </p>
            )}

            <motion.ul
              variants={listContainer}
              initial="hidden"
              animate="show"
              className="mt-2 divide-y divide-slate-100 dark:divide-slate-800"
            >
              {invoices?.map((invoice) => (
                <motion.li key={invoice.id} variants={listItem}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(invoice.id)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {invoice.number}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                        {invoice.propertyTitle} · {invoice.brokerName}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tnum font-display text-lg font-extrabold tracking-tight">
                        {formatRupees(invoice.totalCommission)}
                      </span>
                      <StatusChip
                        label={INVOICE_LABELS[invoice.status]}
                        tone={INVOICE_TONES[invoice.status]}
                      />
                    </div>
                  </button>
                </motion.li>
              ))}
            </motion.ul>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
