import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Modal } from '../../../shared/components/ui/overlays';
import { Badge } from '../../../shared/components/ui/display';
import { Field } from '../../../shared/components/ui/controls';
import { Button, Checkbox, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { frontDeskApi } from '../../../shared/services/frontDeskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { stayApi, type CheckInPayment, type CheckInState } from '../../../shared/services/stayApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import type { StayBooking } from '../reservations/StayStepControls';
import { StepNotice } from '../reservations/StayStepParts';
import { ChooseRoomFor } from './ChooseRoomPanel';
import { Line, PaymentFields } from './DeskParts';
import { newPayment, paymentReady } from './deskPayment';
import { useDeskChange } from './deskHooks';
import { day, guestsText, nightsOf, plural, roomText, rupees, stayText, when } from './deskText';
import { GuestIdForm } from './GuestIdForm';
import { printRegistrationCard } from './registrationCard';
import { SignaturePad } from './SignaturePad';
import { CheckLine, Steps } from './Steps';

const RULE: Record<CheckInPayment, string> = { NONE: 'Nothing has to be paid at check-in', FIRST_NIGHT: 'Rule: the first night is paid at check-in', WHOLE_STAY: 'Rule: the whole stay is paid at check-in' };
interface FlowProps { booking: StayBooking; onDone: () => void; onClose: () => void }

/** Check-in in three stages. Everything is saved as it is entered, so the desk can stop and finish later. */
export function CheckInFlow({ booking, onDone, onClose }: FlowProps) {
  const id = booking.recordId;
  const loaded = useApiResource(async () => {
    const [row, state] = await Promise.all([deskApi.get(id), stayApi.checkIn(id)]);
    return { row, state };
  }, [id]);
  if (!loaded.data) {
    return (
      <Modal open xl onClose={onClose} title={`Check in ${booking.guest}`} subtitle={booking.code}>
        {loaded.error ? <StepNotice tone="danger" text={loaded.error} /> : <PanelLoadState label="Reading the booking" lines={6} />}
      </Modal>
    );
  }
  return <Flow {...loaded.data} refresh={loaded.refresh} onDone={onDone} onClose={onClose} />;
}

function Flow({ row, state: read, refresh, onDone, onClose }: { row: Booking; state: CheckInState; refresh: () => void; onDone: () => void; onClose: () => void }) {
  const { can } = useAuth();
  // A saved guest or card answers with the new state; a refresh of the booking brings a newer one.
  const [saved, setSaved] = useState<{ from: CheckInState; state: CheckInState } | null>(null);
  const state = saved && saved.from === read ? saved.state : read;
  const keep = (next: CheckInState) => setSaved({ from: read, state: next });
  const [step, setStep] = useState(0);
  const [openGuest, setOpenGuest] = useState<number | null>(() => read.guests.find((guest) => guest.needed && guest.missing.length > 0)?.guestNo ?? null);
  const [asking, setAsking] = useState<'sign' | { room: string } | null>(null);
  const [payment, setPayment] = useState(() => newPayment(read.payment.due));
  const [key, setKey] = useState(() => newIdempotencyKey('checkin'));
  const [keys, setKeys] = useState(String(Math.max(1, row.rooms.length)));
  const [vehicle, setVehicle] = useState('');
  const [charges, setCharges] = useState(read.allowRoomCharges);
  const [limit, setLimit] = useState(read.roomChargeLimit === null ? '' : String(read.roomChargeLimit));
  const [why, setWhy] = useState('');
  const { busy, error, setError, run } = useDeskChange();

  const manager = can('stay.override');
  const due = Number(state.payment.due);
  const papers = state.waiting.length === 0 && (!state.cardNeeded || !!state.card);
  const stillNeeded = [...state.waiting, ...(state.cardNeeded && !state.card ? ['Registration card: signature'] : [])];
  const notReady = state.rooms.filter((room) => !room.ready);
  const noRoom = state.rooms.some((room) => !room.number);
  const blocked = state.dateProblem ?? state.insideProblem ?? (noRoom ? 'Choose a room before the guest is checked in.' : null);
  const overLimit = charges && state.roomChargeLimit !== null && (limit.trim() === '' || Number(limit) > state.roomChargeLimit);
  const toAllow = [
    ...(due > 0 ? [`${rupees(due)} is not paid.`] : []),
    ...notReady.map((room) => `Room ${room.number} is ${room.status.toLowerCase()}.`),
    ...(overLimit ? [`More than ${rupees(state.roomChargeLimit!)} may be charged to the room.`] : []),
  ];
  const go = (next: number) => { setError(''); setStep(next); };

  const pay = () => run(async () => {
    await deskApi.pay(row.id, { amount: Number(payment.amount), method: payment.method, reference: payment.reference.trim() || undefined, idempotencyKey: key });
    // No toast: it would cover Finish check-in, and the bill and the stages already show the payment.
    setKey(newIdempotencyKey('checkin'));
    const next = await stayApi.checkIn(row.id);
    keep(next);
    setPayment(newPayment(next.payment.due));
    if (Number(next.payment.due) <= 0) setStep(2);
  });
  const sign = (card: Parameters<typeof stayApi.sign>[1]) => run(async () => {
    keep(await stayApi.sign(row.id, card));
    setAsking(null);
  });
  const finish = () => run(async () => {
    await frontDeskApi.checkIn(row.id, undefined, {
      keysGiven: Number(keys), vehicleNumber: vehicle.trim() || null, allowRoomCharges: charges, ...(charges && limit.trim() !== String(state.roomChargeLimit ?? '') ? { roomChargeLimit: limit.trim() === '' ? null : Number(limit) } : {}),
      ...(toAllow.length > 0 ? { overrideReason: why.trim(), acceptRoomNotReady: notReady.length > 0 } : {}),
    });
    toast.success('Guest checked in', { detail: `${row.bookingCode} · ${row.guestName}` });
    onClose();
    onDone();
  });

  if (asking === 'sign') return <SignaturePad row={row} guests={state.guests.map((guest) => guest.fullName).filter(Boolean)} busy={busy} onClose={() => setAsking(null)} onSign={(signature) => void sign({ kind: 'SCREEN', signature })} />;
  if (asking) return <ChooseRoomFor booking={row} lineId={asking.room} onDone={refresh} onClose={() => setAsking(null)} />;

  const numberOk = /^\d{1,2}$/.test(keys.trim());
  const limitOk = !charges || limit.trim() === '' || Number(limit) >= 0;
  const footer = (
    <>
      {step === 0 && !papers ? (
        <p className="flex min-w-0 basis-full items-start gap-2 text-label text-warning-text sm:flex-1 sm:basis-0 sm:self-center" role="status">
          <Lucide.CircleAlert size={16} className="flex-none" aria-hidden="true" />
          <span className="min-w-0"><span className="font-semibold">Still needed:</span> {stillNeeded.join(' · ')}</span>
        </p>
      ) : null}
      <Button variant="secondary" type="button" disabled={busy} onClick={() => { onClose(); onDone(); }}>Finish later</Button>
      {step > 0 ? <Button variant="secondary" type="button" disabled={busy} onClick={() => go(step - 1)}>Back</Button> : null}
      {step === 0 ? <Button variant="primary" type="button" disabled={busy || !papers} onClick={() => go(1)}>Next: payment</Button>
        : step === 1 ? (due > 0 && !manager ? null : <Button variant={due > 0 ? 'secondary' : 'primary'} type="button" disabled={busy} onClick={() => go(2)}>{due > 0 ? 'Go on unpaid' : 'Next: room and key'}</Button>)
          : <Button variant="primary" type="button" icon={<Lucide.LogIn size={16} aria-hidden="true" />} disabled={busy || !!blocked || !papers || !numberOk || !limitOk || (toAllow.length > 0 && (!manager || why.trim().length < 3))} onClick={() => void finish()}>{busy ? 'Saving…' : 'Finish check-in'}</Button>}
    </>
  );

  return (
    <Modal open xl onClose={busy ? () => undefined : () => { onClose(); onDone(); }} title={`Check in ${row.guestName}`} subtitle={`${row.bookingCode} · ${stayText(row)} · ${roomText(row).main} · ${guestsText(row)}`} footer={footer}>
      <div className="flex flex-col gap-2">
        <Steps label="Check-in" names={['Guest and ID', 'Payment', 'Room and key']} at={step} reached={!papers ? 0 : due > 0 && !manager ? 1 : 2} onGo={go} />
        {blocked ? <StepNotice tone="warning" text={`${blocked} The papers can be done now.`} /> : null}

        {step === 0 ? (
          <>
            {state.idsNeeded ? null : <StepNotice tone="info" text="This hotel does not ask for an ID of guests from India. Guests from abroad always show one." />}
            {state.guests.map((guest) => {
              const open = openGuest === guest.guestNo;
              const done = guest.missing.length === 0;
              return (
                <section key={guest.guestNo} className="pms-panel" aria-label={`Guest ${guest.guestNo}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-body font-semibold text-ink">Guest {guest.guestNo} of {state.adults}{guest.fullName ? `: ${guest.fullName}` : ''}</h3>
                      <p className="text-label text-ink-secondary">{done ? `${guest.idType} ending in ${guest.idLast4}` : !guest.needed ? (guest.saved ? 'Saved' : 'Optional') : guest.saved ? `Still needed: ${guest.missing.join(', ')}` : 'ID not added yet'}</p>
                    </div>
                    {done ? <Badge tone="success">Complete</Badge> : null}
                    <Button variant="secondary" type="button" aria-expanded={open} onClick={() => setOpenGuest(open ? null : guest.guestNo)}>{open ? 'Close' : done || guest.saved ? 'Change' : 'Add ID'}</Button>
                  </div>
                  {open ? (
                    <div className="mt-2">
                      <GuestIdForm
                        reservationId={row.id} guest={guest} needed={guest.needed}
                        onSaved={(next) => {
                          keep(next);
                          toast.success('Guest saved');
                          const waits = (item: (typeof next.guests)[number]) => item.needed && item.missing.length > 0;
                          if (!next.guests.some((item) => item.guestNo === guest.guestNo && waits(item))) setOpenGuest(next.guests.find(waits)?.guestNo ?? null);
                        }}
                      />
                    </div>
                  ) : null}
                </section>
              );
            })}
            <section className="pms-panel" aria-label="Registration card">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="min-w-0 flex-1 text-body font-semibold text-ink">Registration card</h3>
                <Button variant="secondary" type="button" icon={<Lucide.PenLine size={16} aria-hidden="true" />} disabled={busy} onClick={() => setAsking('sign')}>{state.card ? 'Sign again' : 'Sign on the screen'}</Button>
                <Button variant="secondary" type="button" icon={<Lucide.Printer size={16} aria-hidden="true" />} onClick={() => printRegistrationCard(row, state.guests)}>Print</Button>
                {state.card?.kind === 'PAPER' ? null : <Button variant="secondary" type="button" disabled={busy} onClick={() => void sign({ kind: 'PAPER' })}>Signed on paper</Button>}
              </div>
              {state.card ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {state.card.signature ? <img src={state.card.signature} alt="Signature of the guest" className="h-20 rounded-control border border-border" /> : null}
                  <p className="text-label text-ink-secondary">{state.card.kind === 'SCREEN' ? 'Signed on the screen' : 'Signed on paper'}, {when(state.card.signedAt)}. Kept with the booking.</p>
                </div>
              ) : <p className="mt-1 text-label text-ink-secondary">{state.cardNeeded ? 'The guest signs before the key is given.' : 'Not needed at this hotel.'}</p>}
            </section>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <div><Badge tone="info">{RULE[state.payment.rule]}</Badge></div>
            <dl className="flex flex-col gap-2">
              <Line label={`${plural(nightsOf(row), 'night')}, extras and GST`}>{rupees(state.payment.total)}</Line>
              <Line label="Paid">{rupees(state.payment.paid)}</Line>
              <div className="border-t border-hairline pt-2"><Line label={Number(state.payment.balance) < 0 ? 'Paid ahead' : 'Left to pay'} strong>{rupees(Math.abs(Number(state.payment.balance)))}</Line></div>
              {due > 0 && due < Number(state.payment.balance) ? <Line label="Needed now">{rupees(due)}</Line> : null}
            </dl>
            {Number(state.payment.balance) <= 0 ? <StepNotice tone="info" text="Nothing is left to pay." /> : can('payment.record') ? (
              <form className="pms-panel flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void pay(); }}>
                <PaymentFields value={payment} onChange={setPayment} />
                <div><Button variant="primary" type="submit" disabled={busy || !paymentReady(payment)}>{busy ? 'Saving…' : 'Take payment'}</Button></div>
              </form>
            ) : <StepNotice tone="warning" text="Ask someone who may take payments." />}
            {due > 0 ? <p className="flex items-center gap-2 text-label text-ink-secondary"><Lucide.Lock size={16} aria-hidden="true" />Only a manager can check a guest in before this is paid, with a reason.</p> : null}
          </>
        ) : null}

        {step === 2 ? (
          <>
            {state.rooms.map((room) => (
              <div key={room.lineId} className="pms-panel flex flex-wrap items-center gap-2">
                <h3 className="text-body font-semibold text-ink">{room.number ? `Room ${room.number}` : 'No room yet'}{room.type ? `, ${room.type}` : ''}</h3>
                {room.number ? <Badge tone={room.ready ? 'success' : 'warning'}>{room.status}</Badge> : null}
                {can('reservation.update') ? <Button variant="secondary" type="button" className="ml-auto" onClick={() => setAsking({ room: room.lineId })}>{room.number ? 'Change room' : 'Choose a room'}</Button> : null}
              </div>
            ))}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Key cards given" required error={numberOk ? undefined : 'Enter a number.'}><TextField type="number" min={0} max={50} value={keys} onChange={(event) => setKeys(event.target.value)} /></Field>
              <Field label="Vehicle number"><TextField maxLength={30} value={vehicle} onChange={(event) => setVehicle(event.target.value)} /></Field>
              <Field label="Limit for charges to the room" hint={state.roomChargeLimit === null ? 'Empty means no limit' : `The hotel allows ${rupees(state.roomChargeLimit)}`}><TextField type="number" min={0} disabled={!charges} value={limit} onChange={(event) => setLimit(event.target.value)} /></Field>
            </div>
            <Checkbox label="Allow restaurant and other bills on this room" checked={charges} onChange={(event) => setCharges(event.target.checked)} />
            <dl className="flex flex-col gap-2">
              <Line label="Leaves on">{day(row.checkOut)}{row.checkOutTime ? `, ${row.checkOutTime}` : ''}</Line>
              {state.wifiCode ? <Line label="Wi-Fi code for the guest">{state.wifiCode}</Line> : null}
            </dl>
            <ul className="pms-panel grid gap-3 sm:grid-cols-2" aria-label="All checks">
              <CheckLine ok={!state.dateProblem}>{state.dateProblem ?? 'The stay starts today'}</CheckLine>
              <CheckLine ok={!state.insideProblem && !noRoom}>{noRoom ? 'No room is chosen' : state.insideProblem ?? 'Nobody else is in the room'}</CheckLine>
              <CheckLine ok={state.waiting.length === 0}>{state.waiting.length === 0 ? 'The guest details are complete' : state.waiting.join('. ')}</CheckLine>
              <CheckLine ok={notReady.length === 0}>{notReady.length === 0 ? 'The room is ready' : 'The room is not ready'}</CheckLine>
              <CheckLine ok={!state.cardNeeded || !!state.card}>{state.card ? 'The registration card is signed' : state.cardNeeded ? 'The registration card is not signed' : 'No registration card is needed'}</CheckLine>
              <CheckLine ok={due <= 0}>{due > 0 ? `${rupees(due)} is still to pay` : 'The payment rule is met'}</CheckLine>
            </ul>
            {state.guests.some((guest) => guest.form3) ? <StepNotice tone="info" text="Form III must reach the FRRO within 24 hours of arrival. The guest is put on the Form III list when the check-in is finished." /> : null}
            {toAllow.length > 0 ? (
              <div className="pms-panel flex flex-col gap-2">
                <StepNotice tone="warning" text={toAllow.join(' ')} />
                {manager ? <Field label="Why is this allowed?" required><TextField maxLength={450} value={why} onChange={(event) => setWhy(event.target.value)} /></Field> : <p className="flex items-center gap-2 text-label text-ink-secondary"><Lucide.Lock size={16} aria-hidden="true" />Only a manager can allow this.</p>}
              </div>
            ) : null}
          </>
        ) : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}
