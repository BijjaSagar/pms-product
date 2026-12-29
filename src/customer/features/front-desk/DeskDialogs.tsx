import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { ChoiceCards, PaymentFields } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { newPayment, paymentReady } from './deskPayment';
import { fromHotelClock, hotelClock, hotelToday, rupees, stayText, when } from './deskText';

interface DialogProps { row: Booking; onDone: () => void; onClose: () => void }

function Frame({ title, row, action, ready, busy, onSave, onClose, children }: {
  title: string; row: Booking; action: string; ready: boolean; busy: boolean; onSave: () => void; onClose: () => void; children: React.ReactNode;
}) {
  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title={title}
      subtitle={`${row.bookingCode} · ${row.guestName}`}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Go back</Button>
          <Button variant="primary" disabled={busy || !ready} onClick={onSave}>{busy ? 'Saving…' : action}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">{children}</div>
    </Modal>
  );
}

/** Makes a hold, a waitlist entry or a quote a real booking, or gives a waitlist entry or a quote a hold. */
export function ConfirmBookingDialog({ row, onDone, onClose }: DialogProps) {
  const { can } = useAuth();
  const open = Math.max(0, Number(row.advanceDue ?? 0) - Number(row.paid));
  const [as, setAs] = useState<'BOOKING' | 'HOLD'>('BOOKING');
  const [paying, setPaying] = useState(false);
  const [payment, setPayment] = useState(() => newPayment(open));
  const [key] = useState(() => newIdempotencyKey('confirm'));
  const { busy, error, run, dialog } = useDeskChange();
  const takes = as === 'BOOKING' && paying;

  const save = () => run(async (overrideReason) => {
    const saved = await deskApi.confirm(row.id, {
      kind: as, overrideReason,
      ...(takes ? { payment: { amount: Number(payment.amount), method: payment.method, reference: payment.reference.trim() || undefined, idempotencyKey: key } } : {}),
    });
    toast.success(saved.status === 'DRAFT' ? 'The room is on hold' : 'Booking confirmed', { detail: `${saved.bookingCode} · ${saved.guestName}` });
    onClose();
    onDone();
  });

  return (
    <>
      <Frame title={row.status === 'DRAFT' ? 'Confirm this booking' : 'Make this a booking'} row={row} action={as === 'HOLD' ? 'Keep on hold' : 'Confirm booking'} ready={!takes || paymentReady(payment)} busy={busy} onSave={() => void save()} onClose={onClose}>
        <p className="text-body text-ink-secondary">{stayText(row)} · <span className="tnum font-medium text-ink">{rupees(row.totalAmount)}</span>{Number(row.paid) > 0 ? ` · ${rupees(row.paid)} paid` : ''}</p>
        {row.status === 'DRAFT' ? null : (
          <ChoiceCards<'BOOKING' | 'HOLD'>
            legend="What to make" value={as} onChange={setAs}
            options={[
              { value: 'BOOKING', title: 'A booking', text: 'The room is kept for the guest.' },
              { value: 'HOLD', title: 'Only keep a room on hold', text: 'The guest decides later. The hold ends by itself.' },
            ]}
          />
        )}
        {as === 'BOOKING' && can('payment.record') ? <Checkbox checked={paying} onChange={(e) => setPaying(e.target.checked)} label="Take a payment now" /> : null}
        {takes ? <PaymentFields value={payment} onChange={setPayment} hint={open > 0 ? `${rupees(open)} advance is due` : undefined} /> : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}

/** The same dialog for a screen that knows only which booking it is. */
export function ConfirmBookingById({ id, onDone, onClose }: Omit<DialogProps, 'row'> & { id: string }) {
  const booking = useApiResource(() => deskApi.get(id), [id]);
  if (booking.data) return <ConfirmBookingDialog row={booking.data} onDone={onDone} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title="Confirm this booking" footer={<Button variant="secondary" onClick={onClose}>Go back</Button>}>
      {booking.error ? <StepNotice tone="danger" text={booking.error} /> : <PanelLoadState label="Reading the booking" />}
    </Modal>
  );
}

/** Keeps a held room longer. */
export function MoreTimeDialog({ row, latest, onDone, onClose }: DialogProps & { latest?: string }) {
  const [until, setUntil] = useState(() => (latest ? hotelClock(latest) : row.releaseAt ? hotelClock(row.releaseAt) : ''));
  const { busy, error, run, dialog } = useDeskChange();
  const save = () => run(async (reason) => {
    const saved = await deskApi.extendHold(row.id, fromHotelClock(until), reason);
    toast.success('The hold is longer', { detail: `${saved.bookingCode}: until ${saved.releaseAt ? when(saved.releaseAt) : 'it is released'}` });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="Keep the room until" row={row} action="Keep the room" ready={until !== ''} busy={busy} onSave={() => void save()} onClose={onClose}>
        <p className="text-body text-ink-secondary">
          {row.releaseAt ? `The hold ends ${when(row.releaseAt)}. ` : 'This hold has no end time yet. '}
          {row.holdExtended ? 'It was made longer before, so a manager has to allow it now.' : 'You can make it longer once; after that a manager has to allow it.'}
        </p>
        <Field label="Keep until" hint={latest ? `At the latest ${when(latest)}, unless a manager allows more` : 'Hotel time'}>
          <TextField type="datetime-local" min={`${hotelToday()}T00:00`} value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}
