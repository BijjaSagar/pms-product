import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { ConfirmDialog, Modal } from '../../../shared/components/ui/overlays';
import { Button, FieldLabel, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { frontDeskApi } from '../../../shared/services/frontDeskApi';
import { reservationApi, type EarlyLeave } from '../../../shared/services/reservationApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { todayIso } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { PAYMENT_METHODS, REFUND_LATER, stayStepOf, type StayStep } from './stayStep';
import { RefundField, StepNotice } from './StayStepParts';

/** What the step needs to know of a booking, whichever screen it is on. */
export interface StayBooking {
  recordId: string;
  code: string;
  guest: string;
  status: string;
  version?: number;
  currencyCode?: string;
  /** The step that can still be taken back today. */
  undoable?: string | null;
}
interface StepProps { booking: StayBooking; onDone: () => void; onClose: () => void }

/** Asks before a guest is checked in or out, does it, and says what the server answered. */
export function StayStepDialog({ step, ...props }: StepProps & { step: StayStep }) {
  return step === 'Check in' ? <CheckInDialog {...props} /> : <CheckOutDialog {...props} />;
}

function CheckInDialog({ booking, onDone, onClose }: StepProps) {
  const steps = useApiResource(() => reservationApi.steps(booking.recordId), [booking.recordId]);
  /** Why the server held the check-in back: the room is not marked ready, which the desk may accept. */
  const [notReady, setNotReady] = useState('');
  const [refused, setRefused] = useState('');
  const [busy, setBusy] = useState(false);
  const problem = refused || steps.data?.checkIn?.problem || '';

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await frontDeskApi.checkIn(booking.recordId, booking.version, Boolean(notReady));
      toast('Guest checked in', { detail: `${booking.code} · ${booking.guest}`, tone: 'success' });
      onClose();
      onDone();
    } catch (error) {
      const message = displayError(error);
      if (!notReady && /not ready for a guest/.test(message)) setNotReady(message.replace(/ Check in anyway to accept this\.$/, ''));
      else setRefused(message);
    } finally {
      setBusy(false);
    }
  };

  if (problem) {
    return (
      <Modal open onClose={onClose} title="This guest cannot be checked in yet" subtitle={`${booking.code} · ${booking.guest}`} footer={<Button variant="secondary" type="button" onClick={onClose}>Close</Button>}>
        <StepNotice tone="danger" text={problem} />
      </Modal>
    );
  }
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={run}
      title={notReady ? 'Room is not ready' : 'Check in guest?'}
      body={notReady ? `${notReady} Check the guest in anyway?` : `${booking.code} · ${booking.guest} will be checked in.`}
      confirmLabel={notReady ? 'Check in anyway' : 'Check in'}
      autoClose={false}
      busy={busy || (!steps.data && !steps.error)}
    />
  );
}

const EARLY: Array<{ value: EarlyLeave; label: string }> = [
  { value: 'ONE_MORE', label: 'One more night' },
  { value: 'FULL', label: 'The full stay' },
  { value: 'USED', label: 'Only the nights used' },
];

function CheckOutDialog({ booking, onDone, onClose }: StepProps) {
  const { can } = useAuth();
  const steps = useApiResource(() => reservationApi.steps(booking.recordId), [booking.recordId]);
  const info = steps.data?.checkOut;
  const [early, setEarly] = useState<EarlyLeave>('ONE_MORE');
  const [method, setMethod] = useState(PAYMENT_METHODS[1]!);
  const [reference, setReference] = useState('');
  const [refundBy, setRefundBy] = useState('UPI / QR');
  const [unpaid, setUnpaid] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(booking.version);
  const [paymentKey] = useState(() => newIdempotencyKey('checkout'));

  const money = (value: number) => formatCurrency(value, booking.currencyCode ?? 'INR');
  const owed = Number((info?.early ? info.early[early].owed : info?.owed) ?? 0);
  const short = !!info?.early && early === 'USED' && info.early.USED.nights < info.early.ONE_MORE.nights;
  const taking = owed > 0 && !unpaid;
  const needsWhy = short || (owed > 0 && unpaid);
  const ready = !!info && (!taking || can('payment.record')) && (!needsWhy || why.trim().length >= 3) && (!(owed > 0 && unpaid) || dueDate !== '');

  const run = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    let paid = false;
    try {
      let current = version;
      if (taking) {
        // The key names the bill it pays, so pressing again never takes the same money twice.
        const key = `${paymentKey}:${steps.data?.paid}:${owed.toFixed(2)}`;
        current = (await reservationApi.addPayment(booking.recordId, { amount: owed.toFixed(2), method, reference: reference.trim() || undefined, key }, version)).version;
        paid = true;
        setVersion(current);
      }
      await frontDeskApi.checkOut(booking.recordId, current, {
        ...(info?.early ? { earlyLeave: early } : {}),
        ...(needsWhy ? { overrideReason: why.trim() } : {}),
        ...(owed > 0 && unpaid ? { unpaidDueDate: dueDate } : {}),
        ...(owed < 0 && can('payment.refund') && refundBy !== REFUND_LATER ? { refund: { method: refundBy } } : {}),
      });
      toast('Guest checked out', { detail: `${booking.code} · ${booking.guest}`, tone: 'success' });
      onClose();
      onDone();
    } catch (caught) {
      setError(`${paid ? 'The payment was saved, but the guest is not checked out. ' : ''}${displayError(caught)}`);
      if (paid) {
        steps.refresh();
        onDone();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title="Check out guest?"
      subtitle={`${booking.code} · ${booking.guest}`}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant={owed > 0 && unpaid ? 'danger' : 'primary'} type="button" disabled={busy || !ready} onClick={() => void run()}>
            {busy ? 'Saving…' : taking ? 'Take payment and check out' : 'Check out'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {steps.error ? <StepNotice tone="danger" text={steps.error} /> : !info ? <p className="text-label text-ink-secondary">Reading the bill…</p> : null}
        {info ? (
          <>
            {info.overdueNights > 0 ? (
              <StepNotice tone="warning" text={`The guest should have left ${info.overdueNights === 1 ? 'yesterday' : `${info.overdueNights} days ago`}. To charge the extra ${info.overdueNights === 1 ? 'night' : 'nights'}, extend the stay first.`} />
            ) : null}
            {info.early ? (
              <fieldset className="flex flex-col gap-2">
                <legend className="pms-label mb-1">The guest is leaving early. What is charged?</legend>
                {EARLY.filter((option) => option.value !== 'USED' || can('stay.override')).map((option) => {
                  const choice = info.early![option.value];
                  return (
                    <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-body ${early === option.value ? 'border-primary bg-muted-surface' : 'border-border bg-surface'}`}>
                      <input type="radio" name="early-leave" className="accent-[var(--color-primary)]" checked={early === option.value} onChange={() => setEarly(option.value)} />
                      <span className="flex-1 text-ink">{option.label} <span className="text-label text-ink-secondary">({choice.nights} {choice.nights === 1 ? 'night' : 'nights'} in all)</span></span>
                      <span className="tnum font-semibold text-ink">{money(Number(choice.total))}</span>
                    </label>
                  );
                })}
              </fieldset>
            ) : null}
            <dl className="flex items-center justify-between rounded-xl border border-border bg-muted-surface p-3 text-body" aria-live="polite">
              <dt className="font-semibold text-ink">{owed < 0 ? 'Pay back to the guest' : 'The guest has to pay'}</dt>
              <dd className={`tnum font-bold ${owed > 0 ? 'text-warning-text' : 'text-success-text'}`}>{money(Math.abs(owed))}</dd>
            </dl>
            {taking && can('payment.record') ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="checkout-method">Paid by</FieldLabel>
                  <SelectField id="checkout-method" className="w-full" value={method} onChange={(e) => setMethod(e.target.value)}>
                    {PAYMENT_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}
                  </SelectField>
                </div>
                <div>
                  <FieldLabel htmlFor="checkout-reference">Reference (optional)</FieldLabel>
                  <TextField id="checkout-reference" maxLength={100} className="w-full" value={reference} onChange={(e) => setReference(e.target.value)} />
                </div>
              </div>
            ) : null}
            {taking && !can('payment.record') ? <StepNotice tone="warning" text="The bill must be paid first. Ask someone who may take payments." /> : null}
            {owed < 0 ? <RefundField value={refundBy} onChange={setRefundBy} /> : null}
            {owed > 0 && can('stay.override') ? (
              <label className="flex cursor-pointer items-center gap-2 text-body text-ink">
                <input type="checkbox" className="accent-[var(--color-primary)]" checked={unpaid} onChange={(e) => setUnpaid(e.target.checked)} />
                Let the guest leave without paying
              </label>
            ) : null}
            {owed > 0 && !can('stay.override') ? (
              <p className="flex items-center gap-1.5 text-label text-ink-secondary"><Lucide.Lock size={13} aria-hidden="true" /> Only a manager can let a guest leave without paying.</p>
            ) : null}
            {needsWhy ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {owed > 0 && unpaid ? (
                  <div>
                    <FieldLabel htmlFor="checkout-due">Promised for</FieldLabel>
                    <TextField id="checkout-due" type="date" min={todayIso()} className="w-full" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </div>
                ) : null}
                <div>
                  <FieldLabel htmlFor="checkout-why">Why is this allowed?</FieldLabel>
                  <TextField id="checkout-why" maxLength={450} className="w-full" value={why} onChange={(e) => setWhy(e.target.value)} />
                </div>
              </div>
            ) : null}
          </>
        ) : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}

/** Takes back the last step of a stay, with a reason. */
export function UndoStepDialog({ booking, onDone, onClose }: StepProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await reservationApi.undo(booking.recordId, reason.trim(), booking.version);
      toast(`The ${booking.undoable} is undone`, { detail: `${booking.code} · ${booking.guest}`, tone: 'success' });
      onClose();
      onDone();
    } catch (caught) {
      setError(displayError(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={busy ? () => undefined : onClose}
      title={`Undo the ${booking.undoable}?`}
      subtitle={`${booking.code} · ${booking.guest}`}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Keep it</Button>
          <Button variant="danger" type="button" disabled={busy || reason.trim().length < 3} onClick={() => void run()}>{busy ? 'Saving…' : 'Undo'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body text-ink-secondary">The booking goes back to how it was before. Charges of the step come off the bill; money already taken or paid back stays as it is.</p>
        <div>
          <FieldLabel htmlFor="undo-reason">Why is it undone?</FieldLabel>
          <TextArea id="undo-reason" rows={2} autoFocus maxLength={450} className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}

/** "Undo check-in" and the like, on the day of the step, for those who may. */
export function UndoStepButton({ booking, onDone, className }: { booking: StayBooking; onDone: () => void; className?: string }) {
  const { can } = useAuth();
  const [asking, setAsking] = useState(false);
  return (
    <>
      {booking.undoable && can('stay.undo') ? (
        <Button variant="secondary" type="button" className={className} icon={<Lucide.Undo2 size={14} aria-hidden="true" />} onClick={() => setAsking(true)}>
          Undo {booking.undoable}
        </Button>
      ) : null}
      {asking && <UndoStepDialog booking={booking} onDone={onDone} onClose={() => setAsking(false)} />}
    </>
  );
}

/** "Check in" on a confirmed booking, "Check out" on one in house, nothing otherwise or for those who may not. */
export function StayStepButton({ booking, onDone, className }: { booking: StayBooking; onDone: () => void; className?: string }) {
  const { can } = useAuth();
  const step = stayStepOf(booking.status, can);
  const [asking, setAsking] = useState<StayStep | null>(null);
  return (
    <>
      {step && (
        <Button
          variant={step === 'Check in' ? 'success' : 'warning'}
          type="button"
          className={className}
          aria-label={`${step} ${booking.guest}`}
          icon={step === 'Check in' ? <Lucide.LogIn size={14} className="flex-none" aria-hidden="true" /> : <Lucide.LogOut size={14} className="flex-none" aria-hidden="true" />}
          onClick={() => setAsking(step)}
        >
          {step}
        </Button>
      )}
      {asking && <StayStepDialog step={asking} booking={booking} onDone={onDone} onClose={() => setAsking(null)} />}
    </>
  );
}
