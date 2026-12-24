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
          <Lucide.CreditCard size={20} className="flex-none mt-0.5 text-ink-secondary" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-disp3 font-semibold text-ink leading-tight">
                Payments & transactions
              </h1>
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
            className="flex items-center gap-2 cursor-pointer transition-colors"
            title="Refresh payments"
          >
            <Lucide.RefreshCw size={16} className={resource.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Top Summary Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        {[
          { label: 'Settled payments', val: formatCurrency(collected, rows[0]?.currencyCode), sub: 'Collected revenue', Icon: Lucide.CheckCircle2 },
          { label: 'Pending authorizations', val: formatCurrency(pendingAmount, rows[0]?.currencyCode), sub: 'Awaiting settlement', Icon: Lucide.Clock },
          { label: 'Exceptions / failed', val: String(rows.filter((p) => p.status === 'Failed' || p.status === 'Overdue').length), sub: 'Requires staff follow-up', Icon: Lucide.AlertCircle },
        ].map(({ label, val, sub, Icon }) => (
          <section key={label} className="pms-card flex min-w-0 items-start justify-between gap-2 p-3 sm:p-4">
            <div className="min-w-0">
              <p className="pms-label truncate">{label}</p>
              <p className="pms-kpi-value tnum mt-1 text-disp3 font-semibold">{val}</p>
              <p className="pms-helper mt-1 truncate">{sub}</p>
            </div>
            <Icon size={20} className="hidden flex-none sm:block text-ink-secondary" aria-hidden="true" />
          </section>
        ))}
      </div>

      {/* Main Ledger Card */}
      <Card>
        <CardTitle
          icon={Lucide.CreditCard}
          title="Payment ledger"
          subtitle={resource.loading ? 'Loading payment records…' : `${filtered.length} transactions`}
          badge={
            <span className="tnum text-label text-ink-secondary">
              {rows.length} in total
            </span>
          }
          action={
            <span className="pms-helper text-label flex items-center gap-1">
              <Lucide.Info size={16} />
              <span>Payments are posted from guest folios</span>
            </span>
          }
        />
        {resource.error ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg p-4 text-body text-danger-text">
            <Lucide.AlertCircle size={16} />
            <span>Could not load payments: {resource.error}</span>
          </div>
        ) : null}

        {/* Toolbar */}
        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative lg:w-72 lg:flex-none">
            <Lucide.Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary" />
            <TextField
              type="search"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(0); }}
              placeholder="Guest, ref number or folio ID…"
              aria-label="Search payments"
              className="pl-9"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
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
                <th>Reference</th>
                <th>Guest</th>
                <th>Folio</th>
                <th>Date</th>
                <th>Method</th>
                <th>Status</th>
                <th className="text-right">Amount</th>
                {can('payment.refund') ? <th className="text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody>
              {slice.map((p, idx) => (
                <tr key={p.ref} className="transition-colors hover:bg-page/70">
                  <td className="text-center font-medium text-ink-secondary text-label">
                    {safe * PAGE_SIZE + idx + 1}
                  </td>
                  <td className="tnum font-mono font-semibold text-ink text-label">
                    {p.ref}
                    <span className="tnum block font-mono text-label text-ink-secondary font-normal">
                      {p.txn}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.guest} size={36} />
                      <span className="font-medium text-ink text-label">{p.guest}</span>
                    </div>
                  </td>
                  <td className="tnum font-mono text-ink-secondary text-label">{p.bookingId}</td>
                  <td className="tnum text-label text-ink-secondary">{p.date}</td>
                  <td>
                    <span className="inline-flex items-center px-3 py-0.5 rounded-md text-label font-medium bg-subtle text-ink">
                      {p.method}
                    </span>
                  </td>
                  <td>
                    <Badge tone={paymentTone(p.status)}>{p.status}</Badge>
                  </td>
                  <td className="tnum text-right font-semibold text-ink text-label">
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
                        <span className="text-ink-secondary text-label">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
              {resource.loading ? <TableSkeletonRows cols={8} /> : null}
            </tbody>
          </table>
          {!resource.loading && slice.length === 0 ? <p className="pms-helper py-8 text-center text-ink-secondary">No payment transactions match.</p> : null}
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
        title="Issue refund"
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
              label="Refund amount"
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
            <Field label="Refund reason" hint="Audit trail note for accounting">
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
