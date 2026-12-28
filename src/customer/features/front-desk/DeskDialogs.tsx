import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { deskApi, type Booking, type Guarantee } from '../../../shared/services/deskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { ChoiceCards, PaymentFields } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { newPayment, paymentReady } from './deskPayment';
import { guaranteeOptions, isChannel } from './deskGuarantee';
import { freeUntil, fromHotelClock, hotelClock, hotelToday, rupees, stayText, when } from './deskText';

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
  const channel = isChannel(row.bookingSource);
  const [as, setAs] = useState<Guarantee | 'HOLD'>(row.guarantee && row.guarantee !== 'NONE' ? row.guarantee : can('payment.record') ? 'ADVANCE' : 'NONE');
  const [payment, setPayment] = useState(() => newPayment(open));
  const [company, setCompany] = useState(row.companyName ?? '');
  const [gst, setGst] = useState(row.companyGst ?? '');
  const [reference, setReference] = useState(row.referenceId ?? '');
  const [told, setTold] = useState(false);
  const [key] = useState(() => newIdempotencyKey('confirm'));
  const { busy, error, run, dialog } = useDeskChange();
  const enough = open === 0 && Number(row.paid) > 0;
  const ready = as === 'HOLD' || (told && (as === 'ADVANCE' ? enough || paymentReady(payment) : as === 'COMPANY' ? company.trim() !== '' : as === 'CHANNEL' ? reference.trim() !== '' : true));

  const save = () => run(async (overrideReason) => {
    const saved = await deskApi.confirm(row.id, as === 'HOLD' ? { kind: 'HOLD', overrideReason } : {
      kind: 'BOOKING', guarantee: as, termsTold: true, overrideReason,
      ...(as === 'ADVANCE' && Number(payment.amount) > 0 ? { payment: { amount: Number(payment.amount), method: payment.method, reference: payment.reference.trim() || undefined, idempotencyKey: key } } : {}),
      ...(as === 'COMPANY' ? { companyName: company.trim(), companyGst: gst.trim() || undefined } : {}),
      ...(as === 'CHANNEL' ? { referenceId: reference.trim() } : {}),
    });
    toast.success(saved.status === 'DRAFT' ? 'The room is on hold' : 'Booking confirmed', { detail: `${saved.bookingCode} · ${saved.guestName}` });
    onClose();
    onDone();
  });

  const options = guaranteeOptions(open, 'the rule of this booking', null, channel, can('payment.record'));
  return (
    <>
      <Frame title={row.status === 'DRAFT' ? 'Confirm this booking' : 'Make this a booking'} row={row} action={as === 'HOLD' ? 'Keep on hold' : 'Confirm booking'} ready={ready} busy={busy} onSave={() => void save()} onClose={onClose}>
        <p className="text-body text-ink-secondary">{stayText(row)} · <span className="tnum font-medium text-ink">{rupees(row.totalAmount)}</span>{Number(row.paid) > 0 ? ` · ${rupees(row.paid)} paid` : ''}</p>
        <ChoiceCards<Guarantee | 'HOLD'>
          legend="How is the hotel sure of its money?" value={as} onChange={setAs}
          options={[
            ...options,
            ...(row.status === 'DRAFT' ? [] : [{ value: 'HOLD' as const, title: 'Only keep a room on hold', text: 'The guest decides later. The hold ends by itself.' }]),
          ]}
        />
        {as === 'ADVANCE' ? <PaymentFields value={payment} onChange={setPayment} hint={open > 0 ? `${rupees(open)} is due` : undefined} /> : null}
        {as === 'COMPANY' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company" required><TextField maxLength={150} value={company} onChange={(e) => setCompany(e.target.value)} /></Field>
            <Field label="Company GST number"><TextField maxLength={30} value={gst} onChange={(e) => setGst(e.target.value)} /></Field>
          </div>
        ) : null}
        {as === 'CHANNEL' ? <Field label="Booking number at the channel" required><TextField maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} /></Field> : null}
        {row.terms && as !== 'HOLD' ? <StepNotice tone="info" text={`If plans change: ${freeUntil(row.terms) ? `free until ${freeUntil(row.terms)}, then ` : ''}${row.terms.late} Does not arrive: ${row.terms.noShow}`} /> : null}
        {as !== 'HOLD' ? <Checkbox checked={told} onChange={(e) => setTold(e.target.checked)} label="I told the guest the price and the cancellation rule" /> : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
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
