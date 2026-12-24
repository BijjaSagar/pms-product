import { useCallback, useMemo, useState } from 'react';
import { TableSkeletonRows } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/currency';
import type { Invoice } from '../../../shared/types/index';
import { Badge, Card, CardTitle, TableContainer, TableActionBtn } from '../../../shared/components/ui/display';
import { paymentTone } from '../../../shared/utils/status';
import { FilterChip } from '../../../shared/components/ui/controls';
import { Drawer, PromptDialog } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import { folioApi } from '../../../shared/services/folioApi';
import { invoiceFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import { Button, TextField } from '../../../shared/components/ui/primitives';

export function Invoices() {
  const loadInvoices = useCallback(async () => (await folioApi.listInvoices()).map(invoiceFromApi), []);
  const resource = useApiResource(loadInvoices);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const [openId, setOpenId] = useState<string | null>(null);
  const [voidOpen, setVoidOpen] = useState(false);

  const rows: Invoice[] = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (resource.data ?? []).filter(
      (i) =>
        (status === 'All' || i.status === status) &&
        (!needle || i.guest.toLowerCase().includes(needle) || i.id.toLowerCase().includes(needle)),
    );
  }, [resource.data, q, status]);

  const open = rows.find((i) => i.id === openId) ?? null;
  const openRecordId = open?.recordId;
  const previewResource = useApiResource(
    () => (openRecordId ? folioApi.invoice(openRecordId) : Promise.resolve(null)),
    [openRecordId],
  );
  const preview = previewResource.data;

  const handleVoidSubmit = async (reason: string) => {
    if (!open?.recordId || !reason.trim()) return;
    try {
      await folioApi.voidInvoice(open.recordId, reason.trim());
      resource.refresh();
      setOpenId(null);
      setVoidOpen(false);
      toast('Invoice voided', { detail: open.id, tone: 'success' });
    } catch (error) {
      toast('Could not void invoice', { detail: displayError(error), tone: 'danger' });
    }
  };

  return (
    <div className="pms-page">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Lucide.FileText size={20} className="flex-none mt-0.5 text-ink-secondary" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-disp3 font-semibold text-ink leading-tight">
                Invoices & billing documents
              </h1>
              <span className="flex items-center gap-2 rounded-md bg-success-bg px-3 py-0.5 text-micro font-semibold text-success-text border border-success-border/60">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-success-text"></span>
                </span>
                Official records
              </span>
            </div>
            <p className="text-label text-ink-secondary mt-1">
              Official tax invoices, credit notes, guest billing records, and audit receipts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary"
            type="button"
            onClick={() => resource.refresh()}
            className="flex items-center gap-2 cursor-pointer"
            title="Refresh invoices"
          >
            <Lucide.RefreshCw size={16} className={resource.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        {[
          { label: 'Total invoices', val: String(resource.data?.length ?? 0), sub: 'Issued records', Icon: Lucide.FileText },
          { label: 'Issued documents', val: String((resource.data ?? []).filter((i) => i.status === 'Issued').length), sub: 'Official invoices', Icon: Lucide.CheckCircle2 },
          { label: 'Voided invoices', val: String((resource.data ?? []).filter((i) => i.status === 'Void').length), sub: 'Cancelled records', Icon: Lucide.FileX },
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

      <Card>
        <CardTitle
          icon={Lucide.FileText}
          title="Invoices"
          subtitle={resource.loading ? 'Loading invoices…' : `${rows.length} billing documents`}
          badge={
            <span className="flex items-center gap-1 rounded-md bg-info-bg px-2 py-0.5 text-micro font-semibold text-info-text border border-info-border/60">
              {rows.length} Documents
            </span>
          }
        />
        {resource.error ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg p-4 text-body text-danger-text">
            <Lucide.AlertCircle size={16} />
            <span>Could not load invoices: {resource.error}</span>
          </div>
        ) : null}

        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative lg:w-72 lg:flex-none">
            <Lucide.Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary" />
            <TextField
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Guest name or invoice ID…"
              aria-label="Search invoices"
              className="pl-9"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
            {['All', 'Issued', 'Draft', 'Void', 'Credited'].map((s) => (
              <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
                {s}
              </FilterChip>
            ))}
          </div>
          <Button variant="secondary"
            type="button"
            className="self-start lg:self-auto"
            onClick={() => { setQ(''); setStatus('All'); }}
          >
            Reset
          </Button>
        </div>

        <TableContainer>
          <table className="pms-table min-w-[760px]">
            <thead>
              <tr>
                <th className="w-12 text-center">#</th>
                <th>Invoice</th>
                <th>Guest & room</th>
                <th>Due date</th>
                <th>Payment method</th>
                <th>Status</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i, idx) => (
                <tr key={i.id} className="transition-colors hover:bg-page/70">
                  <td className="text-center font-medium text-ink-secondary text-label">
                    {idx + 1}
                  </td>
                  <td className="tnum font-mono font-semibold text-ink text-label">{i.id}</td>
                  <td>
                    <span className="block font-medium text-ink text-label">{i.guest}</span>
                    <span className="tnum block text-label text-ink-secondary">Room {i.room}</span>
                  </td>
                  <td className="tnum text-label text-ink-secondary">{i.due}</td>
                  <td>
                    <span className="inline-flex items-center px-3 py-0.5 rounded-md text-label font-medium bg-subtle text-ink">
                      {i.method}
                    </span>
                  </td>
                  <td>
                    <Badge tone={paymentTone(i.status)}>{i.status}</Badge>
                  </td>
                  <td className="tnum text-right font-semibold text-ink text-label">
                    {formatCurrency(i.amount, i.currencyCode)}
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <TableActionBtn
                        icon={Lucide.FileText}
                        title={`Preview invoice ${i.id}`}
                        onClick={() => setOpenId(i.id)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {resource.loading ? <TableSkeletonRows cols={8} /> : null}
            </tbody>
          </table>
          {!resource.loading && rows.length === 0 ? <p className="pms-helper py-8 text-center text-ink-secondary">No invoices match.</p> : null}
        </TableContainer>
      </Card>

      {/* Invoice Drawer Preview */}
      <Drawer
        open={open !== null}
        onClose={() => setOpenId(null)}
        title={open ? `Invoice ${open.id}` : ''}
        subtitle="Formal guest invoice preview"
      >
        {open ? (
          <div className="flex flex-col gap-4">
            <div
              className="rounded-2xl border p-5 shadow-xs border-border bg-surface"
            >
              <div
                className="flex flex-wrap items-start justify-between gap-3 border-b pb-4 border-border"
              >
                <div>
                  <p className="text-disp2 font-semibold text-ink">
                    {preview?.property?.name ?? 'Grand Horizon Resort'}
                  </p>
                  <p className="text-label text-ink-secondary mt-0.5">
                    {[preview?.property?.addressLine1, preview?.property?.city, preview?.property?.countryCode]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tnum text-title font-semibold text-primary">{open.id}</p>
                  <p className="text-label text-ink-secondary">Issued {open.due}</p>
                  <p className="mt-1">
                    <Badge tone={paymentTone(open.status)}>{open.status}</Badge>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 py-4 text-body">
                <div>
                  <p className="pms-label">Billed to</p>
                  <p className="font-semibold text-ink mt-0.5">{open.guest}</p>
                  <p className="text-label text-ink-secondary">Booking {preview?.bookingCode ?? '—'}</p>
                </div>
                <div>
                  <p className="pms-label">Stay reference</p>
                  <p className="font-semibold text-ink mt-0.5">Folio {preview?.folioNo ?? '—'}</p>
                  <p className="text-label text-ink-secondary">Room {open.room}</p>
                </div>
              </div>

              <div className="mt-2 overflow-x-auto">
                <table className="pms-folio">
                  <thead>
                    <tr>
                      <th className="py-2 text-left text-label font-medium text-ink-secondary">Description</th>
                      <th className="py-2 text-right text-label font-medium text-ink-secondary">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(preview?.lines ?? []).map((line) => (
                      <tr key={line.id}>
                        <td className="py-2 pr-3 text-ink">{line.description}</td>
                        <td className="tnum py-2 text-right text-ink">
                          {formatCurrency(Number(line.totalAmount), preview?.currencyCode)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" className="py-3 text-left text-title font-semibold text-ink">Total invoiced</th>
                      <td className="tnum py-3 text-right text-disp2 font-semibold text-ink">{formatCurrency(open.amount, open.currencyCode)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="no-print flex gap-2">
              <Button variant="secondary"
                type="button"
                className="flex-1 flex items-center justify-center gap-2"
                onClick={() => window.print()}
              >
                <Lucide.Printer size={16} />
                <span>Print</span>
              </Button>
              {open.status === 'Issued' ? (
                <Button variant="danger"
                  type="button"
                  className="flex-1 flex items-center justify-center gap-2"
                  onClick={() => setVoidOpen(true)}
                >
                  <Lucide.FileX size={16} />
                  <span>Void invoice</span>
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Drawer>

      {/* Void Invoice Dialog */}
      <PromptDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        onSubmit={handleVoidSubmit}
        title={`Void invoice ${open?.id}`}
        subtitle="This action will void this invoice record in hotel accounting."
        label="Reason for voiding"
        placeholder="e.g. Invoiced in error, duplicate billing"
        confirmLabel="Void Invoice"
        danger
      />
    </div>
  );
}
