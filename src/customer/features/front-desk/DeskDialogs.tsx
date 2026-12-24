import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { deskApi, type Booking, type Guarantee } from '../../../shared/services/deskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { useApiResource } from '../../../shared/services/useApiResource';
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
      <div className="flex flex-col gap-4">{children}</div>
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
        <p className="text-body text-ink-secondary">{stayText(row)} · <span className="tnum font-semibold text-ink">{rupees(row.totalAmount)}</span>{Number(row.paid) > 0 ? ` · ${rupees(row.paid)} paid` : ''}</p>
        <ChoiceCards<Guarantee | 'HOLD'>
          legend="How is the hotel sure of its money?" name="confirm-guarantee" value={as} onChange={setAs}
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

export function PaymentDialog({ row, onDone, onClose }: DialogProps) {
  const advance = Math.max(0, Number(row.advanceDue ?? 0) - Number(row.paid));
  const [payment, setPayment] = useState(() => newPayment(row.status === 'CHECKED_IN' || advance === 0 ? row.balance : advance));
  const [key] = useState(() => newIdempotencyKey('payment'));
  const { busy, error, run, dialog } = useDeskChange();
  const save = () => run(async () => {
    await deskApi.pay(row.id, { amount: Number(payment.amount), method: payment.method, reference: payment.reference.trim() || undefined, idempotencyKey: key });
    toast.success('Payment saved', { detail: `${rupees(payment.amount)} · ${row.guestName}` });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="Take a payment" row={row} action="Save payment" ready={paymentReady(payment)} busy={busy} onSave={() => void save()} onClose={onClose}>
        <PaymentFields value={payment} onChange={setPayment} hint={`${rupees(row.balance)} is open${advance > 0 ? `, ${rupees(advance)} of it as an advance` : ''}`} />
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}

export function ChangeDatesDialog({ row, onDone, onClose }: DialogProps) {
  const inHouse = row.status === 'CHECKED_IN';
  const [checkIn, setCheckIn] = useState(row.checkIn);
  const [checkOut, setCheckOut] = useState(row.checkOut);
  const { busy, error, run, dialog } = useDeskChange();
  const save = () => run(async (overrideReason) => {
    const saved = await deskApi.change(row, { ...(inHouse ? {} : { checkIn }), checkOut, ...(overrideReason ? { overrideReason } : {}) });
    toast.success('Dates changed', { detail: `${stayText(saved)} · ${rupees(saved.totalAmount)}` });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="Change dates" row={row} action="Save dates" ready={checkOut > checkIn && (checkIn !== row.checkIn || checkOut !== row.checkOut)} busy={busy} onSave={() => void save()} onClose={onClose}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Arrival" hint={inHouse ? 'The guest is already here' : undefined}><TextField type="date" disabled={inHouse} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></Field>
          <Field label="Departure"><TextField type="date" min={checkIn} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></Field>
        </div>
        <p className="text-label text-ink-secondary">The price of a night stays {rupees(row.rooms[0]?.nightlyRate ?? 0)}. The room is checked again for the new dates.</p>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}

/** Gives every room of the booking another type, at a price that is on sale for these dates. */
export function ChangeTypeDialog({ row, onDone, onClose }: DialogProps) {
  const offers = useApiResource(() => deskApi.offers({ checkIn: row.checkIn, checkOut: row.checkOut, adults: row.adults, children: row.children, rooms: row.rooms.length, source: row.bookingSource }), [row.id]);
  const [picked, setPicked] = useState('');
  const { busy, error, run, dialog } = useDeskChange();
  const current = new Set(row.rooms.map((line) => line.roomCategoryId));
  const types = (offers.data?.types ?? []).filter((type) => !(current.size === 1 && current.has(type.id)));
  const all = types.flatMap((type) => type.offers.map((offer) => ({ type, offer, id: `${type.id}|${offer.key}` })));
  const choice = all.find((item) => item.id === picked);
  const save = () => run(async (overrideReason) => {
    const { type, offer } = choice!;
    const saved = await deskApi.change(row, {
      rooms: row.rooms.map((line) => ({
        id: line.id, roomCategoryId: type.id, roomNumber: null, adults: line.adults, children: line.children, infants: line.infants,
        nightlyRate: Number(offer.nightly), ratePlan: offer.planName, mealPlan: offer.mealPlan, billingRoute: line.billingRoute, occupants: line.occupants,
      })),
      ...(overrideReason ? { overrideReason } : {}),
    });
    toast.success('Room type changed', { detail: `${type.name} · ${rupees(saved.totalAmount)}` });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="Change room type" row={row} action="Change room type" ready={!!choice} busy={busy} onSave={() => void save()} onClose={onClose}>
        {offers.error ? <StepNotice tone="danger" text={offers.error} /> : !offers.data ? <p className="text-body text-ink-secondary">Looking for rooms…</p> : null}
        {types.map((type) => {
          const no = type.tooSmall ?? type.full;
          return (
            <fieldset key={type.id} className="rounded-xl border border-border p-3">
              <legend className="px-1 text-body font-semibold text-ink">{type.name}</legend>
              {no || type.offers.length === 0 ? <p className="text-label text-ink-secondary">{no ?? 'No price is saved for this type.'}</p> : type.offers.map((offer) => {
                const id = `${type.id}|${offer.key}`;
                return (
                  <label key={id} className="flex cursor-pointer items-center gap-3 py-1.5 text-body text-ink">
                    <input type="radio" name="new-type" className="accent-[var(--color-primary)]" checked={picked === id} onChange={() => setPicked(id)} />
                    <span className="min-w-0 flex-1">{offer.planName} · {offer.mealName}</span>
                    <span className="tnum font-semibold">{rupees(offer.nightly)} a night</span>
                  </label>
                );
              })}
            </fieldset>
          );
        })}
        {choice ? <p className="text-body text-ink">New total <strong className="tnum">{rupees(choice.offer.total)}</strong> with GST, before extras and discounts. It was {rupees(row.totalAmount)}. The cancellation rule of the booking stays.</p> : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}

/** Notes, the reason for the visit and who booked. */
export function NotesDialog({ row, onDone, onClose }: DialogProps) {
  const [requests, setRequests] = useState(row.specialRequests ?? '');
  const [notes, setNotes] = useState(row.internalNotes ?? '');
  const { busy, error, run, dialog } = useDeskChange();
  const save = () => run(async () => {
    await deskApi.change(row, { specialRequests: requests.trim() || null, internalNotes: notes.trim() || null });
    toast.success('Notes saved', { detail: row.bookingCode });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="Requests and notes" row={row} action="Save notes" ready busy={busy} onSave={() => void save()} onClose={onClose}>
        <Field label="Special requests" hint="The guest sees this"><TextArea rows={3} value={requests} onChange={(e) => setRequests(e.target.value)} /></Field>
        <Field label="Note for staff only"><TextArea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}

/** The guest told the hotel they come after the hour at which the room is let go. */
export function ComingLateDialog({ row, onDone, onClose }: DialogProps) {
  const [time, setTime] = useState(row.checkInTime && row.checkInTime > '18:00' ? row.checkInTime : '21:00');
  const { busy, error, run, dialog } = useDeskChange();
  const save = () => run(async () => {
    await deskApi.comingLate(row.id, time);
    toast.success('The room is kept', { detail: `${row.guestName} comes at ${time}` });
    onClose();
    onDone();
  });
  return (
    <>
      <Frame title="The guest is coming late" row={row} action="Keep the room" ready={time !== ''} busy={busy} onSave={() => void save()} onClose={onClose}>
        <p className="text-body text-ink-secondary">The room is not let go this evening. If the guest does not come, mark the booking as a no-show.</p>
        <Field label="Expected at"><TextField type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </Frame>
      {dialog}
    </>
  );
}
