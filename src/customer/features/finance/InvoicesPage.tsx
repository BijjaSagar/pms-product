import { useCallback, useMemo, useState } from 'react';
import { TableSkeletonRows } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/currency';
import type { Invoice } from '../../../shared/types/index';
import { Badge, Card, CardTitle, TableContainer, TableActionBtn } from '../../../shared/components/ui/display';
import { paymentTone } from '../../../shared/utils/status';
import { Drawer, PromptDialog } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import { folioApi } from '../../../shared/services/folioApi';
import { invoiceFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { FilterToolbar } from '../../../shared/components/ui/FilterToolbar';
import { EmptyNote, FilterChips } from '../../../shared/components/ui/ops';
import { Table, TableBody, TableCell, TableFooter, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { useKept } from '../../../shared/navigation/address';

export function Invoices() {
  const loadInvoices = useCallback(async () => (await folioApi.listInvoices()).map(invoiceFromApi), []);
  const resource = useApiResource(loadInvoices);
  const [q, setQ] = useKept('query', '');
  const [status, setStatus] = useKept('status', 'All');
  const [openId, setOpenId] = useKept<string | null>('open', null);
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
      <PageHeader
        title="Invoices"
        subtitle="Tax invoices, credit notes, billing records and receipts"
        action={<>
          <Button variant="secondary"
            type="button"
            onClick={() => resource.refresh()}
            className="flex items-center gap-2 cursor-pointer"
            title="Refresh invoices"
          >
            <Lucide.RefreshCw size={16} className={resource.loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </Button>
        </>}
      />

      <SummaryStrip
        label="Invoices in numbers"
        items={[
          { label: 'Total invoices', value: String(resource.data?.length ?? 0), hint: 'Issued records', tone: 'primary' },
          { label: 'Issued documents', value: String((resource.data ?? []).filter((i) => i.status === 'Issued').length), hint: 'Official invoices', tone: 'success' },
          { label: 'Voided invoices', value: String((resource.data ?? []).filter((i) => i.status === 'Void').length), hint: 'Cancelled records', tone: 'neutral' },
        ]}
      />

      <FilterToolbar ariaLabel="Search invoices" onClear={() => { setQ(''); setStatus('All'); }} clearDisabled={!q && status === 'All'}>
        <TextField
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); }}
          icon={<Lucide.Search size={16} aria-hidden="true" />} placeholder="Guest name or invoice ID"
          aria-label="Search invoices"
          className="col-span-2 sm:w-72"
        />
        <div className="col-span-2 min-w-0">
          <FilterChips
            label="Filter by status"
            value={status}
            onChange={(next) => { setStatus(next); }}
            options={['All', 'Issued', 'Draft', 'Void', 'Credited'].map((id) => ({ id, label: id }))}
          />
        </div>
      </FilterToolbar>

      <Card>
        <CardTitle
          title="Billing documents"
          subtitle={resource.loading ? 'Loading invoices…' : `${rows.length} ${rows.length === 1 ? 'document' : 'documents'}`}
        />
        {resource.error ? (
          <div className="pms-notice pms-notice-danger mb-2 flex items-center gap-2">
            <Lucide.AlertCircle size={16} />
            <span>Could not load invoices: {resource.error}</span>
          </div>
        ) : null}

        <TableContainer>
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="w-12">#</TableHeaderCell>
                <TableHeaderCell>Invoice</TableHeaderCell>
                <TableHeaderCell>Guest & room</TableHeaderCell>
                <TableHeaderCell>Due date</TableHeaderCell>
                <TableHeaderCell>Payment method</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell className="text-right">Amount</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i, idx) => (
                <TableRow key={i.id} className="transition-colors hover:bg-page/70">
                  <TableCell className="font-medium text-ink-secondary">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="tnum font-semibold text-ink">{i.id}</TableCell>
                  <TableCell>
                    <span className="block font-medium text-ink text-label">{i.guest}</span>
                    <span className="tnum block text-label text-ink-secondary">Room {i.room}</span>
                  </TableCell>
                  <TableCell className="tnum text-ink-secondary">{i.due}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-control text-label font-medium bg-subtle text-ink">
                      {i.method}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge tone={paymentTone(i.status)}>{i.status}</Badge>
                  </TableCell>
                  <TableCell className="tnum text-right font-semibold text-ink">
                    {formatCurrency(i.amount, i.currencyCode)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <TableActionBtn
                        icon={Lucide.FileText}
                        title={`Preview invoice ${i.id}`}
                        onClick={() => setOpenId(i.id)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {resource.loading ? <TableSkeletonRows cols={8} /> : null}
            </TableBody>
          </Table>
          {!resource.loading && rows.length === 0 ? <EmptyNote>No invoices match</EmptyNote> : null}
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
          <div className="flex flex-col gap-2">
            <div
              className="pms-panel"
            >
              <div
                className="flex flex-wrap items-start justify-between gap-2 border-b pb-2 border-border"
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

              <div className="grid grid-cols-2 gap-3 py-2 text-body">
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

              <div className="mt-1 overflow-x-auto">
                <Table className="pms-folio">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Description</TableHeaderCell>
                      <TableHeaderCell className="text-right">Amount</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(preview?.lines ?? []).map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="text-ink">{line.description}</TableCell>
                        <TableCell className="tnum text-right text-ink">
                          {formatCurrency(Number(line.totalAmount), preview?.currencyCode)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableHeaderCell scope="row" className="text-title">Total invoiced</TableHeaderCell>
                      <TableCell className="tnum text-right text-disp2 font-semibold text-ink">{formatCurrency(open.amount, open.currencyCode)}</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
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
                <Button variant="secondary"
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
        subtitle="This action will void this invoice record in hotel accounting"
        label="Reason for voiding"
        placeholder="e.g. Invoiced in error, duplicate billing"
        confirmLabel="Void invoice"
        danger
      />
    </div>
  );
}
