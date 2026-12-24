import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, FieldLabel, SelectField, TextArea } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { frontDeskApi } from '../../../shared/services/frontDeskApi';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { reservationApi } from '../../../shared/services/reservationApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';
import { CheckInFlow } from '../front-desk/CheckInFlow';
import { CheckOutFlow } from '../front-desk/CheckOutFlow';
import { PAYMENT_METHODS, stayStepOf, type StayStep } from './stayStep';
import { StepNotice } from './StayStepParts';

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

/** Takes a guest through check-in or check-out, from whichever screen it is started. */
export function StayStepDialog({ step, ...props }: StepProps & { step: StayStep }) {
  if (!isServerProperty(requireActivePropertyId())) return <DemoStepDialog step={step} {...props} />;
  return step === 'Check in' ? <CheckInFlow {...props} /> : <CheckOutFlow {...props} />;
}

/** A demonstration hotel keeps no papers and no numbered invoices, so its steps only ask once. */
function DemoStepDialog({ step, booking, onDone, onClose }: StepProps & { step: StayStep }) {
  const steps = useApiResource(() => reservationApi.steps(booking.recordId), [booking.recordId]);
  const [method, setMethod] = useState(PAYMENT_METHODS[1]!);
  const [version, setVersion] = useState(booking.version);
  const [paymentKey] = useState(() => newIdempotencyKey('checkout'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const owed = step === 'Check out' ? Number(steps.data?.checkOut?.owed ?? 0) : 0;
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      let current = version;
      if (owed > 0) {
        current = (await reservationApi.addPayment(booking.recordId, { amount: owed.toFixed(2), method, key: `${paymentKey}:${owed.toFixed(2)}` }, version)).version;
        setVersion(current);
      }
      if (step === 'Check in') await frontDeskApi.checkIn(booking.recordId, current);
      else await frontDeskApi.checkOut(booking.recordId, current);
      toast(step === 'Check in' ? 'Guest checked in' : 'Guest checked out', { detail: `${booking.code} · ${booking.guest}`, tone: 'success' });
      onClose();
      onDone();
    } catch (caught) {
      setError(displayError(caught));
      steps.refresh();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open onClose={busy ? () => undefined : onClose} title={`${step} guest?`} subtitle={`${booking.code} · ${booking.guest}`}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="button" disabled={busy || !steps.data} onClick={() => void run()}>{busy ? 'Saving…' : owed > 0 ? 'Take payment and check out' : step}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {owed > 0 ? (
          <>
            <p className="text-body text-ink">The guest has to pay <strong className="tnum">{formatCurrency(owed, booking.currencyCode ?? 'INR')}</strong>.</p>
            <div>
              <FieldLabel htmlFor="checkout-method">Paid by</FieldLabel>
              <SelectField id="checkout-method" className="w-full" value={method} onChange={(e) => setMethod(e.target.value)}>
                {PAYMENT_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}
              </SelectField>
            </div>
          </>
        ) : <p className="text-body text-ink">{booking.guest} will be {step === 'Check in' ? 'checked in' : 'checked out'}.</p>}
        {error || steps.error ? <StepNotice tone="danger" text={error || steps.error!} /> : null}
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
        <Button variant="secondary" type="button" className={className} icon={<Lucide.Undo2 size={16} aria-hidden="true" />} onClick={() => setAsking(true)}>
          Undo {booking.undoable}
        </Button>
      ) : null}
      {asking && <UndoStepDialog booking={booking} onDone={onDone} onClose={() => setAsking(false)} />}
    </>
  );
}

/** "Check in" on a confirmed booking, "Check out" on one in house, nothing otherwise or for those who may not. */
export function StayStepButton({ booking, onDone, className, inList = false }: { booking: StayBooking; onDone: () => void; className?: string; /** One of many in a list, so it stays quiet. */ inList?: boolean }) {
  const { can } = useAuth();
  const step = stayStepOf(booking.status, can);
  const [asking, setAsking] = useState<StayStep | null>(null);
  return (
    <>
      {step && (
        <Button
          variant={inList ? 'secondary' : 'primary'}
          type="button"
          className={className}
          aria-label={`${step} ${booking.guest}`}
          icon={step === 'Check in' ? <Lucide.LogIn size={16} className="flex-none" aria-hidden="true" /> : <Lucide.LogOut size={16} className="flex-none" aria-hidden="true" />}
          onClick={() => setAsking(step)}
        >
          {step}
        </Button>
      )}
      {asking && <StayStepDialog step={asking} booking={booking} onDone={onDone} onClose={() => setAsking(null)} />}
    </>
  );
}
