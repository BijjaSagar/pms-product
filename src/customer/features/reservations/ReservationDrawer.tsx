import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { ConfirmDialog, Modal } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import type { NavTarget } from '../../../shared/config/navigation';
import type { Reservation, ReservationStatus } from '../../../shared/types/index';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { Badge } from '../../../shared/components/ui/display';
import { formatCurrency } from '../../../shared/utils/currency';
import { reservationTone } from '../../../shared/utils/status';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { ConfirmBookingById } from '../front-desk/DeskDialogs';
import { CloseBookingDialog } from './CloseBookingDialog';
import { StayStepButton, UndoStepButton } from './StayStepControls';
import { PAYMENT_METHODS } from './stayStep';
import { showRange } from '../../../shared/utils/date';

/* Reservation status as a badge; the tone comes from the shared status mapping. */
export function StatusPill({ status }: { status: ReservationStatus }) {
  return (
    <Badge tone={reservationTone(status) ?? 'neutral'} dot>
      {status}
    </Badge>
  );
}

type Step = 'confirm' | 'no-show' | 'cancel';

export function ReservationDrawer({
  r,
  onClose,
  onConfirm,
  onChanged,
  onPayment,
  onEdit,
  go,
}: {
  r: Reservation;
  onClose: () => void;
  onConfirm: (id: string) => Promise<boolean>;
  /** After a step made here, so the list and this panel show what the server holds. */
  onChanged: () => void;
  onPayment: (id: string, payment: { amount: string; method: string; reference?: string; key?: string }) => Promise<boolean>;
  onEdit: (id: string, patch: Record<string, unknown>) => Promise<boolean>;
  go: (target: NavTarget) => void;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editCheckIn, setEditCheckIn] = useState(r.checkInIso?.slice(0, 10) ?? '');
  const [editCheckOut, setEditCheckOut] = useState(r.checkOutIso?.slice(0, 10) ?? '');
  const [isUpdating, setIsUpdating] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState(PAYMENT_METHODS[0]);
  const [payReference, setPayReference] = useState('');
  const [payKey, setPayKey] = useState('');
  const { can } = useAuth();
  const [isPaying, setIsPaying] = useState(false);

  const money = (amount: number) => formatCurrency(amount, r.currencyCode ?? 'INR');
  const tax = r.taxAmount ?? 0;
  const charges = r.total - tax;
  const balance = Math.max(0, r.balance);
  const booking = { recordId: r.recordId ?? r.id, code: r.id, guest: r.guest, status: r.status, version: r.version, currencyCode: r.currencyCode, undoable: r.undoable };
  /** A hotel on the server can take a payment with it; a demonstration hotel only asks once. */
  const onServer = isServerProperty(requireActivePropertyId());
  const canClose = (r.status === 'Confirmed' || r.status === 'Pending') && can('reservation.cancel');
  const isLive = r.status === 'Pending' || r.status === 'Confirmed' || r.status === 'Checked-in';

  const handleSaveDates = async () => {
    if (!editCheckIn || !editCheckOut) {
      toast('Please enter both dates', { tone: 'warning' });
      return;
    }
    if (editCheckIn >= editCheckOut) {
      toast('Check-out date must be after check-in date', { tone: 'warning' });
      return;
    }
    setIsUpdating(true);
    const ok = await onEdit(r.recordId ?? r.id, { checkInDate: editCheckIn, checkOutDate: editCheckOut, version: r.version });
    setIsUpdating(false);
    if (ok) {
      toast('Stay dates updated', { detail: showRange(editCheckIn, editCheckOut), tone: 'success' });
      setEditOpen(false);
    }
  };

  const openPayment = () => {
    setPayAmount(balance > 0 ? balance.toFixed(2) : '');
    setPayReference('');
    setPayKey(newIdempotencyKey('payment'));
    setPayOpen(true);
  };

  const handleSavePayment = async () => {
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('Enter an amount above 0', { tone: 'warning' });
      return;
    }
    if (amount > balance + 0.001) {
      toast('Payment is more than the balance due', { detail: `Balance due is ${money(balance)}`, tone: 'warning' });
      return;
    }
    setIsPaying(true);
    const ok = await onPayment(r.id, { amount: amount.toFixed(2), method: payMethod, reference: payReference.trim() || undefined, key: payKey });
    setIsPaying(false);
    if (ok) {
      toast('Payment recorded', { detail: `${money(amount)} · ${payMethod}`, tone: 'success' });
      setPayOpen(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-2 text-label text-ink">
        <div className="flex items-center justify-between border-b pb-2 border-border">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-body text-ink">{r.guest}</span>
            <StatusPill status={r.status} />
          </div>
          <span className="font-semibold text-body text-ink">{money(r.total)}</span>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-control border border-border bg-page p-2">
          <div>
            <span className="text-label text-ink-secondary">Room</span>
            <p className="font-medium text-ink">{r.roomSummary ?? (r.roomNumber ? `Room ${r.roomNumber} (${r.roomType})` : `Unassigned (${r.roomType})`)}</p>
          </div>
          <div>
            <span className="text-label text-ink-secondary">Rate plan</span>
            <p className="font-medium text-ink">{r.ratePlan}</p>
          </div>
          <div>
            <span className="text-label text-ink-secondary">Stay dates</span>
            <p className="font-medium text-ink">{r.checkIn} – {r.checkOut} ({r.nights}n)</p>
          </div>
          <div>
            <span className="text-label text-ink-secondary">Guests</span>
            <p className="font-medium text-ink">{r.adults + r.children} Guests</p>
          </div>
        </div>

        <div className="rounded-control border border-border p-2 flex flex-col gap-2">
          <div className="flex justify-between">
            <span className="text-ink-secondary">Charges (before tax):</span>
            <span className="font-medium text-ink">{money(charges)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-secondary">Tax:</span>
            <span className="font-medium text-ink">{money(tax)}</span>
          </div>
          <div className="flex justify-between border-t border-hairline pt-1">
            <span className="text-ink-secondary">Total:</span>
            <span className="font-medium text-ink">{money(r.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-secondary">Amount paid:</span>
            <span className="font-medium text-success-text">{money(r.paid)}</span>
          </div>
          <div className="flex justify-between font-semibold border-t border-hairline pt-1">
            <span>Balance due:</span>
            <span className={balance > 0 ? 'text-warning-text' : 'text-ink'}>{money(balance)}</span>
          </div>
          {r.balance < 0 ? (
            <div className="flex justify-between font-medium text-success-text">
              <span>To pay back to the guest:</span>
              <span>{money(-r.balance)}</span>
            </div>
          ) : null}
          {r.closing ? (
            <p className="border-t border-hairline pt-2 text-ink-secondary">
              {r.closing.reason ?? 'No reason was given'} · {Number(r.closing.charge) > 0 ? `charge ${money(Number(r.closing.charge) + Number(r.closing.tax))} with GST` : 'free of charge'}{r.closing.by ? ` · ${r.closing.by}` : ''}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {r.status === 'Pending' && can('reservation.update') && (
          <Button variant="primary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={() => setStep('confirm')}>
            <Lucide.CheckCircle2 size={16} />
            <span>Confirm</span>
          </Button>
        )}
        <StayStepButton booking={booking} onDone={onChanged} className="flex-1 justify-center" />
        <UndoStepButton booking={booking} onDone={onChanged} className="flex-1 justify-center" />
        {isLive && (
          <Button variant="secondary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={openPayment} disabled={balance <= 0}>
            <Lucide.Wallet size={16} />
            <span>Add payment</span>
          </Button>
        )}
        {isLive && (
          <Button variant="secondary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={() => setEditOpen(true)}>
            <Lucide.CalendarClock size={16} />
            <span>Modify dates</span>
          </Button>
        )}
        {r.status === 'Checked-in' && (
          <Button variant="secondary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={() => { go({ view: 'folios' }); onClose(); }}>
            <Lucide.Receipt size={16} />
            <span>Open folio</span>
          </Button>
        )}
        {canClose && (
          <Button variant="secondary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={() => setStep('no-show')}>
            <Lucide.UserX size={16} />
            <span>No-show</span>
          </Button>
        )}
        {canClose && (
          <Button variant="secondary" type="button" className="flex-1 flex items-center justify-center gap-2 cursor-pointer" onClick={() => setStep('cancel')}>
            <Lucide.XCircle size={16} />
            <span>Cancel booking</span>
          </Button>
        )}
      </div>

      {/* Date amendment modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Modify stay dates"
        subtitle={r.status === 'Checked-in' ? `${r.guest} has checked in, so only the check-out date can change` : `Update check-in and check-out dates for ${r.guest}`}
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setEditOpen(false)} disabled={isUpdating}>
              Cancel
            </Button>
            <Button variant="primary" type="button" onClick={() => void handleSaveDates()} disabled={isUpdating}>
              {isUpdating ? 'Saving…' : 'Save dates'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 py-2">
          <div>
            <label className="block text-label font-medium text-ink mb-1">Check-in date</label>
            <TextField
              type="date"
              value={editCheckIn}
              onChange={(e) => setEditCheckIn(e.target.value)}
              disabled={r.status === 'Checked-in'}
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-label font-medium text-ink mb-1">Check-out date</label>
            <TextField
              type="date"
              value={editCheckOut}
              onChange={(e) => setEditCheckOut(e.target.value)}
              className="w-full"
            />
          </div>
        </div>
      </Modal>

      {/* Advance payment modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Add payment"
        subtitle={`Balance due ${money(balance)}`}
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setPayOpen(false)} disabled={isPaying}>
              Cancel
            </Button>
            <Button variant="primary" type="button" onClick={() => void handleSavePayment()} disabled={isPaying}>
              {isPaying ? 'Saving…' : 'Record payment'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 py-2">
          <div>
            <label className="block text-label font-medium text-ink mb-1" htmlFor="pay-amount">Amount</label>
            <TextField id="pay-amount" type="number" min="0" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full" />
          </div>
          <div>
            <label className="block text-label font-medium text-ink mb-1" htmlFor="pay-method">Method</label>
            <SelectField id="pay-method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full">
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>{method}</option>
              ))}
            </SelectField>
          </div>
          <div>
            <label className="block text-label font-medium text-ink mb-1" htmlFor="pay-ref">Reference</label>
            <TextField id="pay-ref" value={payReference} maxLength={120} onChange={(e) => setPayReference(e.target.value)} className="w-full" />
          </div>
        </div>
      </Modal>

      {step === 'cancel' || step === 'no-show' ? (
        <CloseBookingDialog kind={step} booking={booking} onDone={onChanged} onClose={() => setStep(null)} />
      ) : null}

      {step === 'confirm' && onServer ? <ConfirmBookingById id={booking.recordId} onDone={onChanged} onClose={() => setStep(null)} /> : null}
      <ConfirmDialog
        open={step === 'confirm' && !onServer}
        onClose={() => setStep(null)}
        onConfirm={() => {
          setStep(null);
          void onConfirm(r.id).then((ok) => {
            if (ok) toast('Reservation confirmed', { detail: r.id, tone: 'success' });
          });
        }}
        title="Confirm reservation?"
        body={`${r.id} · ${r.guest} will be confirmed.`}
        confirmLabel="Confirm"
      />
    </>
  );
}
