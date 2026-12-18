import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { propertyLogoApi } from '../../../shared/services/propertyLogoApi';
import type { PropertyDetails } from '../../../shared/services/propertyApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';
import {
  amountInWords,
  formatInvoiceDate,
  formatInvoiceDateTime,
  printInvoiceDocument,
  type InvoiceCopyLabel,
  type InvoiceDocumentData,
} from './invoiceUtils';

const COPY_LABELS: InvoiceCopyLabel[] = [
  'ORIGINAL FOR RECIPIENT',
  'DUPLICATE FOR ACCOUNTS',
  'OFFICE COPY',
];

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Could not read logo'));
    reader.readAsDataURL(blob);
  });
}

export function PrintableInvoiceModal({
  open,
  onClose,
  invoice,
  property,
  loading = false,
  error = null,
}: {
  open: boolean;
  onClose: () => void;
  invoice: InvoiceDocumentData | null;
  property?: PropertyDetails | null;
  loading?: boolean;
  error?: string | null;
}) {
  const [copyLabel, setCopyLabel] = useState<InvoiceCopyLabel>('ORIGINAL FOR RECIPIENT');
  const [loadedLogo, setLoadedLogo] = useState<{ propertyId: string; url: string } | null>(null);

  const hasLogo = property ? propertyLogoApi.status(property).hasLogo : false;
  const propertyId = property?.id ?? null;

  useEffect(() => {
    if (!open || !propertyId || !hasLogo) return;
    let cancelled = false;
    propertyLogoApi
      .image(propertyId)
      .then(blobToDataUrl)
      .then((url) => {
        if (!cancelled && url) setLoadedLogo({ propertyId, url });
      })
      .catch(() => {
        if (!cancelled) setLoadedLogo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, propertyId, hasLogo]);

  const logoDataUrl = open && propertyId && hasLogo && loadedLogo?.propertyId === propertyId ? loadedLogo.url : null;

  const handlePrint = () => {
    if (!invoice) return;
    printInvoiceDocument(invoice, { copyLabel, logoDataUrl });
    toast.success('Print dialog opened', { detail: `${invoice.invoiceNumber} (${copyLabel})` });
  };

  const money = (value: number) => formatCurrency(value, invoice?.property.currencyCode ?? 'INR');

  const guestsLabel =
    invoice && invoice.adults !== null
      ? `${invoice.adults} Adult${invoice.adults === 1 ? '' : 's'}${invoice.children ? `, ${invoice.children} Child${invoice.children === 1 ? '' : 'ren'}` : ''}`
      : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      xl
      title={invoice ? `${invoice.documentKind} · ${invoice.invoiceNumber}` : 'Tax Invoice'}
      subtitle={invoice ? `${invoice.billedToName} · Booking ${invoice.bookingCode}` : 'Preparing printable invoice…'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Invoice copy type">
            {COPY_LABELS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setCopyLabel(label)}
                className={`cursor-pointer rounded-control border px-2.5 py-1 text-micro font-bold tracking-wide transition-colors ${
                  copyLabel === label
                    ? 'border-primary bg-soft text-primary'
                    : 'border-border bg-surface text-ink-secondary hover:bg-hover-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              type="button"
              disabled={!invoice || loading}
              onClick={handlePrint}
              icon={<Lucide.Printer size={14} />}
            >
              Print / Save PDF
            </Button>
          </div>
        </div>
      }
    >
      {error ? (
        <div role="alert" className="rounded-control border border-danger-border bg-danger-bg p-4 text-label text-danger-text">
          Could not prepare invoice: {error}
        </div>
      ) : loading || !invoice ? (
        <div className="flex items-center justify-center gap-2 py-12 text-label text-ink-muted">
          <Lucide.Loader2 size={16} className="animate-spin" />
          <span>Loading invoice details…</span>
        </div>
      ) : (
        <article className="mx-auto flex flex-col gap-4 rounded-card border border-border bg-surface p-5 text-label text-ink shadow-xs">
          {/* Top Header */}
          <div className="flex flex-col justify-between gap-4 border-b-2 border-ink pb-4 sm:flex-row sm:items-start">
            <div className="flex items-start gap-3">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt={invoice.property.name}
                  className="max-h-14 max-w-28 flex-none rounded-control object-contain"
                />
              ) : null}
              <div className="min-w-0">
                <h2 className="text-disp2 font-bold tracking-tight text-ink">{invoice.property.name}</h2>
                {invoice.property.addressLines.map((line, i) => (
                  <p key={i} className="text-label text-ink-secondary">{line}</p>
                ))}
                {invoice.property.phone ? (
                  <p className="text-label text-ink-secondary">Tel: {invoice.property.phone}</p>
                ) : null}
                {invoice.property.website ? (
                  <p className="text-label text-ink-secondary">{invoice.property.website}</p>
                ) : null}
                {invoice.property.gstn ? (
                  <p className="mt-1 font-semibold text-ink">
                    GSTIN: <span className="font-mono">{invoice.property.gstn}</span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col items-start gap-1 sm:items-end sm:text-right">
              <span className="text-disp2 font-extrabold tracking-wide text-ink">{invoice.documentKind}</span>
              <span className="rounded-control border border-ink px-2 py-0.5 text-micro font-bold tracking-wider text-ink">
                {copyLabel}
              </span>
              <p className="mt-1 font-mono text-title font-bold text-primary">{invoice.invoiceNumber}</p>
              <p className="text-ink-secondary">Invoice Date: <strong className="text-ink">{formatInvoiceDate(invoice.invoiceDate)}</strong></p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <Badge tone={invoice.folioStatus === 'SETTLED' ? 'success' : 'info'} size="sm">
                  {invoice.folioStatus}
                </Badge>
                {invoice.documentKind === 'PROFORMA INVOICE' ? (
                  <Badge tone="warning" size="sm">Interim Bill</Badge>
                ) : null}
              </div>
            </div>
          </div>

          {/* Billed To + Stay Details */}
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="rounded-control border border-border bg-page/40 p-3">
              <p className="text-micro font-bold uppercase tracking-wider text-ink-muted">
                Billed To ({invoice.payer === 'COMPANY' ? 'Company Account' : 'Guest'})
              </p>
              <p className="mt-1 text-title font-bold text-ink">{invoice.billedToName}</p>
              {invoice.payer === 'COMPANY' ? (
                <p className="text-ink-secondary">Guest / Occupant: <strong className="text-ink">{invoice.guestName}</strong></p>
              ) : null}
              {invoice.billedToGstin ? (
                <p className="text-ink-secondary">
                  GSTIN: <span className="font-mono font-semibold text-ink">{invoice.billedToGstin}</span>
                </p>
              ) : null}
              {invoice.billedToAddress ? <p className="text-ink-secondary">{invoice.billedToAddress}</p> : null}
              {invoice.billedToPhone ? <p className="text-ink-secondary">Phone: {invoice.billedToPhone}</p> : null}
              {invoice.billedToEmail ? <p className="text-ink-secondary">Email: {invoice.billedToEmail}</p> : null}
            </section>

            <section className="rounded-control border border-border bg-page/40 p-3">
              <p className="text-micro font-bold uppercase tracking-wider text-ink-muted">Stay &amp; Reservation Details</p>
              <dl className="mt-1 space-y-0.5">
                <InfoRow label="Booking Ref" value={invoice.bookingCode} mono />
                <InfoRow
                  label="Stay Dates"
                  value={`${formatInvoiceDate(invoice.checkIn)} – ${formatInvoiceDate(invoice.checkOut)} (${invoice.nights}N)`}
                />
                <InfoRow
                  label="Room(s)"
                  value={`${invoice.roomNumbers.join(', ') || 'Unassigned'}${invoice.roomCategories.length ? ` · ${invoice.roomCategories.join(', ')}` : ''}`}
                />
                {guestsLabel ? <InfoRow label="Guests" value={guestsLabel} /> : null}
                {invoice.mealPlan || invoice.ratePlan ? (
                  <InfoRow label="Plan" value={[invoice.ratePlan, invoice.mealPlan].filter(Boolean).join(' · ')} />
                ) : null}
                {invoice.property.state || invoice.property.country ? (
                  <InfoRow label="Place of Supply" value={[invoice.property.state, invoice.property.country].filter(Boolean).join(', ')} />
                ) : null}
              </dl>
            </section>
          </div>

          {/* Itemized Charges */}
          <section>
            <h3 className="mb-1.5 text-micro font-bold uppercase tracking-wider text-ink-muted">Itemized Charges</h3>
            <div className="overflow-x-auto rounded-control border border-border">
              <table className="w-full border-collapse text-left text-label">
                <thead>
                  <tr className="border-b border-border bg-muted-surface text-micro font-bold uppercase tracking-wide text-ink-secondary">
                    <th className="px-2 py-2 text-center">#</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Particulars</th>
                    <th className="px-2 py-2 text-center">SAC</th>
                    <th className="px-2 py-2 text-right">Amount</th>
                    <th className="px-2 py-2 text-right">Discount</th>
                    <th className="px-2 py-2 text-right">Taxable</th>
                    <th className="px-2 py-2 text-right">Tax</th>
                    <th className="px-2 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoice.lines.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-3 py-6 text-center text-ink-muted">
                        No charges recorded on this folio yet.
                      </td>
                    </tr>
                  ) : (
                    invoice.lines.map((line, index) => (
                      <tr key={line.id} className={line.isPending ? 'bg-page/60' : undefined}>
                        <td className="px-2 py-2 text-center text-ink-muted">{index + 1}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-ink-secondary">{formatInvoiceDate(line.date)}</td>
                        <td className="px-2 py-2">
                          <span className="block font-semibold text-ink">{line.description}</span>
                          {line.isPending ? (
                            <span className="block text-micro italic text-ink-muted">Expected at check-out</span>
                          ) : null}
                        </td>
                        <td className="px-2 py-2 text-center font-mono text-ink-secondary">{line.sacCode}</td>
                        <td className="tnum px-2 py-2 text-right font-mono">{money(line.amount)}</td>
                        <td className="tnum px-2 py-2 text-right font-mono text-ink-secondary">
                          {line.discountAmount > 0 ? `−${money(line.discountAmount)}` : '—'}
                        </td>
                        <td className="tnum px-2 py-2 text-right font-mono">{money(line.taxableValue)}</td>
                        <td className="tnum px-2 py-2 text-right font-mono text-ink-secondary">{line.taxRate}%</td>
                        <td className="tnum px-2 py-2 text-right font-mono font-bold text-ink">{money(line.lineTotal)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Tax Breakdown + Totals */}
          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="mb-1.5 text-micro font-bold uppercase tracking-wider text-ink-muted">
                  {invoice.isIndiaGst ? 'GST Summary' : 'Tax Breakdown'}
                </h3>
                <div className="overflow-x-auto rounded-control border border-border">
                  <table className="w-full border-collapse text-left text-label">
                    <thead>
                      <tr className="border-b border-border bg-muted-surface text-micro font-bold uppercase tracking-wide text-ink-secondary">
                        <th className="px-2 py-1.5">Slab</th>
                        <th className="px-2 py-1.5 text-right">Taxable</th>
                        {invoice.isIndiaGst ? (
                          <>
                            <th className="px-2 py-1.5 text-right">CGST</th>
                            <th className="px-2 py-1.5 text-right">SGST</th>
                          </>
                        ) : null}
                        <th className="px-2 py-1.5 text-right">Total Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {invoice.taxSlabs.length === 0 ? (
                        <tr>
                          <td colSpan={invoice.isIndiaGst ? 5 : 3} className="px-2 py-3 text-center text-ink-muted">
                            No tax applied.
                          </td>
                        </tr>
                      ) : (
                        invoice.taxSlabs.map((slab) => (
                          <tr key={slab.taxRate}>
                            <td className="px-2 py-1.5 font-mono">{slab.taxRate}%{invoice.isIndiaGst ? ' GST' : ''}</td>
                            <td className="tnum px-2 py-1.5 text-right font-mono">{money(slab.taxableValue)}</td>
                            {invoice.isIndiaGst ? (
                              <>
                                <td className="tnum px-2 py-1.5 text-right font-mono text-ink-secondary">
                                  {slab.cgstRate}% · {money(slab.cgstAmount)}
                                </td>
                                <td className="tnum px-2 py-1.5 text-right font-mono text-ink-secondary">
                                  {slab.sgstRate}% · {money(slab.sgstAmount)}
                                </td>
                              </>
                            ) : null}
                            <td className="tnum px-2 py-1.5 text-right font-mono font-bold">{money(slab.taxAmount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-control border border-border bg-page/50 px-3 py-2 text-label">
                <span className="font-bold text-ink">Amount in Words: </span>
                <span className="text-ink-secondary">{amountInWords(invoice.grandTotal, invoice.property.currencyCode)}</span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-control border border-border bg-page/40 p-3.5">
              <dl className="space-y-1.5 font-mono">
                <SummaryRow label="Gross Charges" value={money(invoice.grossTotal)} />
                {invoice.discountTotal > 0 ? (
                  <SummaryRow label="Less: Discount" value={`−${money(invoice.discountTotal)}`} />
                ) : null}
                <SummaryRow label="Taxable Subtotal" value={money(invoice.taxableTotal)} />
                <SummaryRow
                  label={invoice.isIndiaGst ? 'Total GST (CGST + SGST)' : 'Total Taxes'}
                  value={money(invoice.taxTotal)}
                />
                <div className="my-1.5 flex justify-between gap-3 border-y border-ink py-2 text-title font-extrabold text-ink">
                  <dt className="font-sans">Grand Total</dt>
                  <dd className="tnum">{money(invoice.grandTotal)}</dd>
                </div>
                <SummaryRow label="Payments Received (Net)" value={money(invoice.paidTotal)} />
                <div className="flex justify-between gap-3 border-t border-dashed border-border pt-2 font-bold text-ink">
                  <dt className="font-sans">
                    {invoice.balance < 0
                      ? 'Excess Paid / Credit'
                      : invoice.balance === 0
                        ? 'Balance Due (Settled)'
                        : 'Balance Payable'}
                  </dt>
                  <dd className="tnum">{money(Math.abs(invoice.balance))}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Payments Ledger */}
          <section>
            <h3 className="mb-1.5 text-micro font-bold uppercase tracking-wider text-ink-muted">Payment &amp; Refund Ledger</h3>
            <div className="overflow-x-auto rounded-control border border-border">
              <table className="w-full border-collapse text-left text-label">
                <thead>
                  <tr className="border-b border-border bg-muted-surface text-micro font-bold uppercase tracking-wide text-ink-secondary">
                    <th className="px-2 py-1.5">Date &amp; Time</th>
                    <th className="px-2 py-1.5">Mode</th>
                    <th className="px-2 py-1.5">Reference</th>
                    <th className="px-2 py-1.5">Handled By</th>
                    <th className="px-2 py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoice.payments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-ink-muted">
                        No payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    invoice.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="whitespace-nowrap px-2 py-1.5 text-ink-secondary">{formatInvoiceDateTime(p.date)}</td>
                        <td className="px-2 py-1.5 font-medium text-ink">
                          {p.kind === 'REFUND' ? 'Refund' : 'Payment'} · {p.mode}
                        </td>
                        <td className="px-2 py-1.5 font-mono text-ink-secondary">{p.reference || '—'}</td>
                        <td className="px-2 py-1.5 text-ink-secondary">{p.receivedBy || '—'}</td>
                        <td className="tnum px-2 py-1.5 text-right font-mono font-bold text-ink">
                          {p.kind === 'REFUND' ? '−' : ''}{money(p.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Declaration & Signatures */}
          <footer className="border-t border-border pt-3 text-micro text-ink-muted">
            <p>
              <strong className="text-ink-secondary">Declaration:</strong> We declare that this invoice shows the actual price of the
              hospitality services described and that all particulars are true and correct.
              {invoice.documentKind === 'PROFORMA INVOICE'
                ? ' This is a proforma folio statement; final tax invoice is issued upon check-out.'
                : ''}
              {invoice.property.city ? ` All disputes are subject to ${invoice.property.city} jurisdiction.` : ''}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-8 pt-2">
              <div className="border-t border-border pt-1.5 text-ink-secondary">Guest / Company Representative Signature</div>
              <div className="border-t border-border pt-1.5 text-right text-ink-secondary">
                Authorized Signatory · For {invoice.property.name}
              </div>
            </div>
          </footer>
        </article>
      )}
    </Modal>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className={`text-right font-semibold text-ink ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-ink-secondary">
      <dt className="font-sans">{label}</dt>
      <dd className="tnum text-ink">{value}</dd>
    </div>
  );
}
