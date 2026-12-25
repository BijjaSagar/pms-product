import { useCallback, useMemo, useState } from 'react';
import { TableSkeletonRows } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/currency';
import type { Payment } from '../../../shared/types/index';
import { Avatar, Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { paymentTone } from '../../../shared/utils/status';
import { Pagination } from '../../../shared/components/ui/controls';
import { Field } from '../../../shared/components/ui/controls';
import { inputClass } from '../../../shared/utils/styling';
import { Modal } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import { folioApi } from '../../../shared/services/folioApi';
import { paymentFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { FilterToolbar } from '../../../shared/components/ui/FilterToolbar';
import { EmptyNote, FilterChips } from '../../../shared/components/ui/ops';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { useKept } from '../../../shared/navigation/address';

const PAGE_SIZE = 8;

export function Payments() {
  const loadPayments = useCallback(async () => (await folioApi.listPayments()).map(paymentFromApi), []);
  const resource = useApiResource(loadPayments);
  const rows = useMemo(() => resource.data ?? [], [resource.data]);
  const { can } = useAuth();
  const [q, setQ] = useKept('query', '');
  const [status, setStatus] = useKept('status', 'All');
  const [page, setPage] = useKept('page', 0);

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
      <PageHeader
        title="Payments"
        subtitle="Gateway transactions, refunds and settlements"
        action={<>
          <Button variant="secondary"
            type="button"
            onClick={() => resource.refresh()}
            className="flex items-center gap-2 cursor-pointer transition-colors"
            title="Refresh payments"
          >
            <Lucide.RefreshCw size={16} className={resource.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </>}
      />

      <SummaryStrip
        label="Payments in numbers"
        items={[
          { label: 'Settled payments', value: formatCurrency(collected, rows[0]?.currencyCode), hint: 'Collected revenue', tone: 'success' },
          { label: 'Pending authorizations', value: formatCurrency(pendingAmount, rows[0]?.currencyCode), hint: 'Awaiting settlement', tone: 'neutral' },
          { label: 'Exceptions / failed', value: String(rows.filter((p) => p.status === 'Failed' || p.status === 'Overdue').length), hint: 'Requires staff follow-up', tone: 'danger' },
        ]}
      />

      <FilterToolbar ariaLabel="Search payments" onClear={() => { setQ(''); setStatus('All'); setPage(0); }} clearDisabled={!q && status === 'All'}>
        <TextField
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(0); }}
          icon={<Lucide.Search size={16} aria-hidden="true" />} placeholder="Guest, ref number or folio ID"
          aria-label="Search payments"
          className="col-span-2 sm:w-72"
        />
        <div className="col-span-2 min-w-0">
          <FilterChips
            label="Filter by status"
            value={status}
            onChange={(next) => { setStatus(next); setPage(0); }}
            options={['All', 'Paid', 'Pending', 'Partially refunded', 'Refunded', 'Failed'].map((id) => ({ id, label: id }))}
          />
        </div>
      </FilterToolbar>

      <Card>
        <CardTitle
          title="Payment ledger"
          subtitle={resource.loading ? 'Loading payment records…' : `${filtered.length} of ${rows.length} payments, posted from guest folios`}
        />
        {resource.error ? (
          <div className="pms-notice pms-notice-danger mb-2 flex items-center gap-2">
            <Lucide.AlertCircle size={16} />
            <span>Could not load payments: {resource.error}</span>
          </div>
        ) : null}

        <TableContainer>
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="w-12">#</TableHeaderCell>
                <TableHeaderCell>Reference</TableHeaderCell>
                <TableHeaderCell>Guest</TableHeaderCell>
                <TableHeaderCell>Folio</TableHeaderCell>
                <TableHeaderCell>Date</TableHeaderCell>
                <TableHeaderCell>Method</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell className="text-right">Amount</TableHeaderCell>
                {can('payment.refund') ? <TableHeaderCell className="text-right">Action</TableHeaderCell> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {slice.map((p, idx) => (
                <TableRow key={p.ref} className="transition-colors hover:bg-page/70">
                  <TableCell className="font-medium text-ink-secondary">
                    {safe * PAGE_SIZE + idx + 1}
                  </TableCell>
                  <TableCell className="tnum font-semibold text-ink">
                    {p.ref}
                    <span className="tnum block font-mono text-label text-ink-secondary font-normal">
                      {p.txn}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar name={p.guest} size={24} />
                      <span className="font-medium text-ink text-label">{p.guest}</span>
                    </div>
                  </TableCell>
                  <TableCell className="tnum text-ink-secondary">{p.bookingId}</TableCell>
                  <TableCell className="tnum text-ink-secondary">{p.date}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-control text-label font-medium bg-subtle text-ink">
                      {p.method}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge tone={paymentTone(p.status)}>{p.status}</Badge>
                  </TableCell>
                  <TableCell className="tnum text-right font-semibold text-ink">
                    {formatCurrency(p.amount, p.currencyCode)}
                  </TableCell>
                  {can('payment.refund') ? (
                    <TableCell className="text-right">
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
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
              {resource.loading ? <TableSkeletonRows cols={8} /> : null}
            </TableBody>
          </Table>
          {!resource.loading && slice.length === 0 ? <EmptyNote>No payments match</EmptyNote> : null}
        </TableContainer>

        <div className="mt-2 pt-1">
          <Pagination
            page={safe}
            totalPages={pages}
            onChange={setPage}
            summary={filtered.length === 0 ? '' : `Showing ${safe * PAGE_SIZE + 1} to ${Math.min((safe + 1) * PAGE_SIZE, filtered.length)} of ${filtered.length} payments`}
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
              {isSubmitting ? 'Processing…' : 'Process refund'}
            </Button>
          </>
        }
      >
        {refundModal ? (
          <div className="flex flex-col gap-2 py-2">
            <Field
              label="Refund amount"
              hint={`Max available: ${formatCurrency(refundModal.payment.amount, refundModal.payment.currencyCode)}`}
            >
              <TextField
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
              <TextField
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
