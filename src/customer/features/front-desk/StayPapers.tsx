import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { stayApi, type Invoice, type PhotoSide } from '../../../shared/services/stayApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { StepNotice } from '../reservations/StayStepParts';
import { EmptyNote } from './DeskParts';
import { rupees, when } from './deskText';
import { printInvoice } from './taxInvoice';

export function InvoiceList({ invoices, bookingCode, empty }: { invoices: Invoice[]; bookingCode: string; empty: string }) {
  if (invoices.length === 0) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul className="divide-y divide-divider">
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex flex-wrap items-center gap-3 py-2.5 text-body">
          <span className="min-w-0 flex-1 text-ink">
            <strong>{invoice.number}</strong> · {invoice.billTo.name}
            <span className="block text-label text-ink-secondary">{invoice.cancelled ? `Cancelled: ${invoice.cancelled.reason ?? 'no reason'}` : `${when(invoice.issuedAt)}, ${invoice.issuedBy}`}</span>
          </span>
          {invoice.cancelled ? <Badge size="sm" tone="danger">Cancelled</Badge> : null}
          <span className="tnum font-semibold text-ink">{rupees(invoice.total)}</span>
          <Button variant="secondary" type="button" aria-label={`Print ${invoice.number}`} icon={<Lucide.Printer size={14} aria-hidden="true" />} onClick={() => printInvoice(invoice, bookingCode)}>Print</Button>
        </li>
      ))}
    </ul>
  );
}

export function InvoicesCard({ reservationId, bookingCode, version }: { reservationId: string; bookingCode: string; version: string }) {
  const invoices = useApiResource(() => stayApi.invoices(reservationId), [reservationId, version]);
  return (
    <Card>
      <CardTitle icon={Lucide.FileText} title="Invoices" />
      {invoices.error ? <StepNotice tone="danger" text={invoices.error} /> : <InvoiceList invoices={invoices.data ?? []} bookingCode={bookingCode} empty="The invoice is made at check-out." />}
    </Card>
  );
}

/** The IDs that were taken, with the photos for those who may open them. */
export function IdRecords({ reservationId, version }: { reservationId: string; version: string }) {
  const { can } = useAuth();
  const state = useApiResource(() => stayApi.checkIn(reservationId), [reservationId, version]);
  const [open, setOpen] = useState<{ guestNo: number; side: PhotoSide; name: string } | null>(null);
  const known = (state.data?.guests ?? []).filter((guest) => guest.saved);
  return (
    <Card>
      <CardTitle icon={Lucide.IdCard} title="IDs" subtitle={can('guest.id') ? 'Opening a photo is written in the activity log' : undefined} />
      {state.error ? <StepNotice tone="danger" text={state.error} /> : known.length === 0 ? <EmptyNote>No ID has been added yet.</EmptyNote> : (
        <ul className="divide-y divide-divider">
          {known.map((guest) => (
            <li key={guest.guestNo} className="flex flex-wrap items-center gap-2 py-2.5 text-body">
              <span className="min-w-0 flex-1 text-ink"><strong>{guest.fullName}</strong> · {guest.nationality ?? 'Nationality not known'}
                <span className="block text-label text-ink-secondary">{guest.idType ? `${guest.idType}${guest.idLast4 ? ` ending in ${guest.idLast4}` : ''}` : 'No ID'}{guest.missing.length > 0 ? ` · still needed: ${guest.missing.join(', ')}` : ''}</span>
              </span>
              {can('guest.id') ? guest.photos.map((side) => <Button key={side} variant="secondary" type="button" onClick={() => setOpen({ guestNo: guest.guestNo, side, name: guest.fullName })}>{side === 'FRONT' ? 'Open front' : 'Open back'}</Button>) : null}
            </li>
          ))}
        </ul>
      )}
      {open ? <PhotoDialog reservationId={reservationId} {...open} onClose={() => setOpen(null)} /> : null}
    </Card>
  );
}

function PhotoDialog({ reservationId, guestNo, side, name, onClose }: { reservationId: string; guestNo: number; side: PhotoSide; name: string; onClose: () => void }) {
  const photo = useApiResource(async () => URL.createObjectURL(await stayApi.openPhoto(reservationId, guestNo, side)), [reservationId, guestNo, side]);
  const url = photo.data;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <Modal open wide onClose={onClose} title={`ID of ${name}`} subtitle={side === 'FRONT' ? 'Front' : 'Back'} footer={<Button variant="secondary" type="button" onClick={onClose}>Close</Button>}>
      {photo.error ? <StepNotice tone="danger" text={photo.error} /> : url ? <img src={url} alt={`ID of ${name}`} className="mx-auto max-h-[65dvh] rounded-xl" /> : <p role="status" className="text-body text-ink-secondary">Opening the photo…</p>}
    </Modal>
  );
}
