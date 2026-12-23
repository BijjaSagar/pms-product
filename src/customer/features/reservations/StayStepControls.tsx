import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { ConfirmDialog } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { frontDeskApi } from '../../../shared/services/frontDeskApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { todayIso } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { stayStepOf, type StayStep } from './stayStep';

/** What the step needs to know of a booking, whichever screen it is on. */
export interface StayBooking {
  recordId: string;
  code: string;
  guest: string;
  status: string;
  version?: number;
  checkInIso?: string;
  balance: number;
  currencyCode?: string;
}

/** Asks before a guest is checked in or out, does it, and says what the server answered. */
export function StayStepDialog({ step, booking, onDone, onClose }: { step: StayStep; booking: StayBooking; onDone: () => void; onClose: () => void }) {
  /** Why the server held a check-in back: the room is not marked ready, which the desk may accept. */
  const [notReady, setNotReady] = useState('');
  const [busy, setBusy] = useState(false);
  const checkingIn = step === 'Check in';

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (checkingIn) await frontDeskApi.checkIn(booking.recordId, booking.version, Boolean(notReady));
      else await frontDeskApi.checkOut(booking.recordId, booking.version);
      toast(checkingIn ? 'Guest checked in' : 'Guest checked out', { detail: `${booking.code} · ${booking.guest}`, tone: 'success' });
      onClose();
      onDone();
    } catch (error) {
      const message = displayError(error);
      if (checkingIn && !notReady && /not ready for a guest/.test(message)) {
        setNotReady(message.replace(/ Check in anyway to accept this\.$/, ''));
        return;
      }
      toast(checkingIn ? 'Guest not checked in' : 'Guest not checked out', { detail: message, tone: 'danger' });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const arrival = booking.checkInIso?.slice(0, 10) ?? '';
  const body = notReady
    ? `${notReady} Check the guest in anyway?`
    : checkingIn
      ? arrival > todayIso()
        ? `${booking.guest} is due on ${new Date(`${arrival}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, which is not today. Check in anyway?`
        : `${booking.code} · ${booking.guest} will be checked in.`
      : booking.balance > 0
        ? `${booking.guest} still owes ${formatCurrency(booking.balance, booking.currencyCode ?? 'INR')}. Check out without settling it?`
        : `${booking.code} · ${booking.guest} will be checked out.`;

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={run}
      title={notReady ? 'Room is not ready' : `${step} guest?`}
      body={body}
      confirmLabel={notReady ? 'Check in anyway' : step}
      autoClose={false}
      busy={busy}
      danger={!checkingIn && booking.balance > 0}
    />
  );
}

/** "Check in" on a confirmed booking, "Check out" on one in house, nothing otherwise or for those who may not. */
export function StayStepButton({ booking, onDone }: { booking: StayBooking; onDone: () => void }) {
  const { can } = useAuth();
  const step = stayStepOf(booking.status, can);
  const [asking, setAsking] = useState<StayStep | null>(null);
  return (
    <>
      {step && (
        <Button
          variant={step === 'Check in' ? 'success' : 'warning'}
          type="button"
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
