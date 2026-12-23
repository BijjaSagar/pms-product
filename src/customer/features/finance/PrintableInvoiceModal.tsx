import { useEffect, useRef, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { propertyLogoApi } from '../../../shared/services/propertyLogoApi';
import type { PropertyDetails } from '../../../shared/services/propertyApi';
import { toast } from '../../../shared/utils/toast';
import { INVOICE_PAGE_WIDTH, invoiceHtml, printInvoiceDocument } from './invoiceDocument';
import type { InvoiceCopyLabel, InvoiceDocumentData } from './invoiceUtils';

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

  const options = { copyLabel, logoDataUrl, accent: getComputedStyle(document.documentElement).getPropertyValue('--color-primary') };

  const handlePrint = () => {
    if (!invoice) return;
    printInvoiceDocument(invoice, options);
    toast.success('Print dialog opened', { detail: `${invoice.invoiceNumber} (${copyLabel})` });
  };

  const missing = invoice && property
    ? [
        !hasLogo && 'logo',
        !property.addressLine1 && 'street address',
        !invoice.property.phone && 'phone number',
        invoice.isIndiaGst && !invoice.property.gstn && 'GSTIN',
      ].filter((part): part is string => Boolean(part))
    : [];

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
        <div className="flex flex-col gap-3">
          {missing.length > 0 ? (
            <p className="flex items-start gap-2 rounded-control border border-warning-border bg-warning-bg p-3 text-label text-warning-text">
              <Lucide.Info size={14} className="mt-0.5 flex-none" />
              <span>Not on this bill yet: {missing.join(', ')}. Add {missing.length === 1 ? 'it' : 'them'} in Settings, under Property Details. This note does not print.</span>
            </p>
          ) : null}
          <InvoicePreview html={invoiceHtml(invoice, options)} title={`${invoice.documentKind} ${invoice.invoiceNumber}`} />
        </div>
      )}
    </Modal>
  );
}

/** The printed page itself, scaled to the space there is; on a phone it stays readable and scrolls sideways. */
function InvoicePreview({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(1123);

  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setScale(Math.min(1.15, Math.max(0.6, node.clientWidth / INVOICE_PAGE_WIDTH))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="overflow-x-auto" tabIndex={0} role="group" aria-label="Bill preview">
      <div className="mx-auto overflow-hidden rounded-control border border-border shadow-sm" style={{ width: INVOICE_PAGE_WIDTH * scale, height: height * scale }}>
        <iframe
          title={title}
          srcDoc={html}
          sandbox="allow-same-origin"
          tabIndex={-1}
          onLoad={(event) => setHeight(event.currentTarget.contentDocument?.body.scrollHeight || 1123)}
          className="block border-0"
          style={{ width: INVOICE_PAGE_WIDTH, height, transform: `scale(${scale})`, transformOrigin: '0 0' }}
        />
      </div>
    </div>
  );
}
