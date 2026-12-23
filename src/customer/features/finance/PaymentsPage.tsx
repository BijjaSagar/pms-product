import { useCallback, useMemo, useState } from 'react';
import { TableSkeletonRows } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/currency';
import type { Payment } from '../../../shared/types/index';
import { Avatar, Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { paymentTone } from '../../../shared/utils/status';
import { FilterChip, Pagination } from '../../../shared/components/ui/controls';
import { Field } from '../../../shared/components/ui/controls';
import { inputClass } from '../../../shared/utils/styling';
import { Modal } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import { folioApi } from '../../../shared/services/folioApi';
import { paymentFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { Button, TextField, PlainInput } from '../../../shared/components/ui/primitives';

const PAGE_SIZE = 8;

export function Payments() {
  const loadPayments = useCallback(async () => (await folioApi.listPayments()).map(paymentFromApi), []);
  const resource = useApiResource(loadPayments);
  const rows = useMemo(() => resource.data ?? [], [resource.data]);
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const [page, setPage] = useState(0);

  // Refund Modal State
  const [refundModal, setRefundModal] = useState<{ payment: Payment; amount: string; reason: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (p) =>
        (status === 'All' || p.status === status) &&
        (!needle ||
          p.guest.toLowerCase().includes(needle) ||
          p.ref.toLowerCase().includes(needle) ||
          p.bookingId.toLowerCase().includes(needle)),
    );
  }, [rows, q, status]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safe = Math.min(page, pages - 1);
  const slice = filtered.slice(safe * PAGE_SIZE, safe * PAGE_SIZE + PAGE_SIZE);
  const collected = rows.filter((p) => p.status === 'Paid').reduce((s, p) => s + p.amount, 0);
  const pendingAmount = rows.filter((p) => p.status === 'Pending').reduce((s, p) => s + p.amount, 0);

  const handleRefundSubmit = async () => {
    if (!refundModal?.payment.recordId) return;
    const { payment, amount, reason } = refundModal;
    const recordId = payment.recordId;
    if (!recordId) return;
    const numAmount = Number(amount);
    if (!amount || numAmount <= 0 || numAmount > payment.amount) {
      toast(`Refund amount must be between 0.01 and ${payment.amount}`, { tone: 'warning' });
      return;
    }
    if (!reason.trim()) {
      toast('Please enter a reason for the refund', { tone: 'warning' });
      return;
    }
    setIsSubmitting(true);
    try {
      await folioApi.refund(recordId, amount, reason.trim());
      resource.refresh();
      toast('Refund processed', { detail: `${payment.ref} · ${formatCurrency(numAmount, payment.currencyCode)}`, tone: 'success' });
      setRefundModal(null);
    } catch (error) {
      toast('Refund failed', { detail: displayError(error), tone: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pms-page">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-white shadow-xs shadow-primary/20 mt-0.5">
            <Lucide.CreditCard size={20} strokeWidth={2.4} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-disp3 font-bold tracking-tight text-ink leading-tight">
                Payments & Transactions
              </h1>
              <span className="flex items-center gap-1.5 rounded-full bg-success-bg px-2.5 py-0.5 text-micro font-bold text-success-text border border-success-border/60">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success-text opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-success-text"></span>
                </span>
                Live Gateway
              </span>
            </div>
            <p className="text-label text-ink-secondary mt-1">
              Track payment gateway transactions, process refunds, and review payment settlements
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary"
            type="button"
            onClick={() => resource.refresh()}
            className="flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Refresh payments"
          >
            <Lucide.RefreshCw size={13} className={resource.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Top Summary Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        {[
          { label: 'Settled Payments', val: formatCurrency(collected, rows[0]?.currencyCode), sub: 'Collected revenue', Icon: Lucide.CheckCircle2 },
          { label: 'Pending Authorizations', val: formatCurrency(pendingAmount, rows[0]?.currencyCode), sub: 'Awaiting settlement', Icon: Lucide.Clock },
          { label: 'Exceptions / Failed', val: String(rows.filter((p) => p.status === 'Failed' || p.status === 'Overdue').length), sub: 'Requires staff follow-up', Icon: Lucide.AlertCircle },
        ].map(({ label, val, sub, Icon }) => (
          <section key={label} className="pms-card flex min-w-0 items-start justify-between gap-2 p-3 sm:p-3.5">
            <div className="min-w-0">
              <p className="pms-label truncate">{label}</p>
              <p className="pms-kpi-value tnum mt-1 text-disp3 font-bold">{val}</p>
              <p className="pms-helper mt-1 truncate">{sub}</p>
            </div>
            <div className="hidden h-10 w-10 flex-none items-center justify-center rounded-xl bg-ink/[0.03] text-primary sm:flex">
              <Icon size={20} />
            </div>
          </section>
        ))}
      </div>

      {/* Main Ledger Card */}
      <Card>
        <CardTitle
          icon={Lucide.CreditCard}
          iconBg="bg-gradient-to-tr from-primary to-dark-accent text-white shadow-xs shadow-primary/20"
          title="Payment Ledger"
          subtitle={resource.loading ? 'Loading payment records…' : `${filtered.length} transactions`}
          badge={
            <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-micro font-bold text-primary border border-primary/30">
              {rows.length} Total
            </span>
          }
          action={
            <span className="pms-helper text-label flex items-center gap-1">
              <Lucide.Info size={13} />
              <span>Payments are posted from guest folios</span>
            </span>
          }
        />
        {resource.error ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg p-4 text-body text-danger-text">
            <Lucide.AlertCircle size={18} />
            <span>Could not load payments: {resource.error}</span>
          </div>
        ) : null}

        {/* Toolbar */}
        <div className="mb-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative lg:w-72 lg:flex-none">
            <Lucide.Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <TextField
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(0); }}
              placeholder="Guest, ref number or folio ID…"
              aria-label="Search payments"
              className="pl-9"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
            {['All', 'Paid', 'Pending', 'Partially refunded', 'Refunded', 'Failed'].map((s) => (
              <FilterChip key={s} active={status === s} onClick={() => { setStatus(s); setPage(0); }}>
                {s}
              </FilterChip>
            ))}
          </div>
          <Button variant="secondary"
            type="button"
            className="self-start lg:self-auto"
            onClick={() => { setQ(''); setStatus('All'); setPage(0); }}
          >
            Reset
          </Button>
        </div>

        {/* Table */}
        <TableContainer>
          <table className="pms-table min-w-[760px]">
            <thead>
              <tr>
                <th className="w-12 text-center">#</th>
                <th>REFERENCE</th>
                <th>GUEST</th>
                <th>FOLIO</th>
                <th>DATE</th>
                <th>METHOD</th>
                <th>STATUS</th>
                <th className="text-right">AMOUNT</th>
                {can('payment.refund') ? <th className="text-right">ACTION</th> : null}
              </tr>
            </thead>
            <tbody>
              {slice.map((p, idx) => (
                <tr key={p.ref} className="transition-colors hover:bg-page/70">
                  <td className="text-center font-medium text-ink-muted text-label">
                    {safe * PAGE_SIZE + idx + 1}
                  </td>
                  <td className="tnum font-mono font-bold text-ink text-label">
                    {p.ref}
                    <span className="tnum block font-mono text-label text-ink-muted font-normal">
                      {p.txn}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.guest} size={36} />
                      <span className="font-semibold text-ink text-label">{p.guest}</span>
                    </div>
                  </td>
                  <td className="tnum font-mono text-ink-secondary text-label">{p.bookingId}</td>
                  <td className="tnum text-label text-ink-secondary">{p.date}</td>
                  <td>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-label font-medium bg-muted-surface text-ink">
                      {p.method}
                    </span>
                  </td>
                  <td>
                    <Badge tone={paymentTone(p.status)}>{p.status}</Badge>
                  </td>
                  <td className="tnum text-right font-bold text-ink text-label">
                    {formatCurrency(p.amount, p.currencyCode)}
                  </td>
                  {can('payment.refund') ? (
                    <td className="text-right">
                      {['Paid', 'Partially refunded'].includes(p.status) ? (
                        <Button variant="secondary"
                          type="button"
                          className="text-danger-text hover:bg-danger-bg border-danger-border/60"
                          onClick={() =>
                            setRefundModal({
                              payment: p,
                              amount: p.amount.toFixed(2),
                              reason: '',
                            })
                          }
                        >
                          Refund
                        </Button>
                      ) : (
                        <span className="text-ink-muted text-label">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
              {resource.loading ? <TableSkeletonRows cols={8} /> : null}
            </tbody>
          </table>
          {!resource.loading && slice.length === 0 ? <p className="pms-helper py-8 text-center text-ink-muted">No payment transactions match.</p> : null}
        </TableContainer>

        <div className="mt-4 pt-1">
          <Pagination
            page={safe}
            totalPages={pages}
            onChange={setPage}
            summary={`Showing ${filtered.length > 0 ? safe * PAGE_SIZE + 1 : 0} to ${Math.min((safe + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length} payments`}
          />
        </div>
      </Card>

      {/* Refund Modal */}
      <Modal
        open={refundModal !== null}
        onClose={() => setRefundModal(null)}
        title="Issue Refund"
        subtitle={refundModal ? `Refund for ${refundModal.payment.guest} (${refundModal.payment.ref})` : ''}
        footer={
          <>
            <Button variant="secondary"
              type="button"
              onClick={() => setRefundModal(null)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button variant="danger"
              type="button"
              onClick={() => void handleRefundSubmit()}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Processing…' : 'Process Refund'}
            </Button>
          </>
        }
      >
        {refundModal ? (
          <div className="flex flex-col gap-4 py-2">
            <Field
              label="Refund Amount"
              hint={`Max available: ${formatCurrency(refundModal.payment.amount, refundModal.payment.currencyCode)}`}
            >
              <PlainInput
                type="number"
                step="0.01"
                min="0.01"
                max={refundModal.payment.amount}
                value={refundModal.amount}
                onChange={(e) => setRefundModal({ ...refundModal, amount: e.target.value })}
                className={inputClass('tnum')}
                autoFocus
              />
            </Field>
            <Field label="Refund Reason" hint="Audit trail note for accounting">
              <input
                type="text"
                placeholder="e.g. Early departure, billing dispute, service complaint"
                value={refundModal.reason}
                onChange={(e) => setRefundModal({ ...refundModal, reason: e.target.value })}
                className={inputClass()}
              />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
