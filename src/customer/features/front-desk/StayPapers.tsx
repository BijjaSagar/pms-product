import * as Lucide from 'lucide-react';
import { Badge } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import type { Invoice } from '../../../shared/services/stayApi';
import { rupees, when } from './deskText';
import { printInvoice } from './taxInvoice';
import { EmptyNote } from '../../../shared/components/ui/ops';

export function InvoiceList({ invoices, bookingCode, empty }: { invoices: Invoice[]; bookingCode: string; empty: string }) {
  if (invoices.length === 0) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="pms-rows">
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex flex-wrap items-center gap-2 py-2 text-body">
          <span className="min-w-0 flex-1 text-ink">
            <strong>{invoice.number}</strong> · {invoice.billTo.name}
            <span className="block text-label text-ink-secondary">{invoice.cancelled ? `Cancelled: ${invoice.cancelled.reason ?? 'no reason'}` : `${when(invoice.issuedAt)}, ${invoice.issuedBy}`}</span>
          </span>
          {invoice.cancelled ? <Badge tone="danger">Cancelled</Badge> : null}
          <span className="tnum font-medium text-ink">{rupees(invoice.total)}</span>
          <Button variant="secondary" type="button" aria-label={`Print ${invoice.number}`} icon={<Lucide.Printer size={16} aria-hidden="true" />} onClick={() => printInvoice(invoice, bookingCode)}>Print</Button>
        </li>
      ))}
    </ul>
  );
}
