import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, FieldLabel, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { reservationApi } from '../../../shared/services/reservationApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';
import { REFUND_LATER } from './stayStep';
import { RefundField, StepNotice } from './StayStepParts';

/** A hold, a waitlist entry and a quote are let go, not cancelled: there is no booking to charge for yet. */
const LET_GO: Record<string, { title: string; verb: string; keep: string; why: string; done: string }> = {
  DRAFT: { title: 'Release this hold?', verb: 'Release the hold', keep: 'Keep the hold', why: 'Why is it released?', done: 'Hold released' },
  WAITLIST: { title: 'Take the guest off the waitlist?', verb: 'Take off the waitlist', keep: 'Keep waiting', why: 'Why?', done: 'Taken off the waitlist' },
  QUOTE: { title: 'Drop this quote?', verb: 'Drop the quote', keep: 'Keep the quote', why: 'Why?', done: 'Quote dropped' },
};

/** Cancels a booking or marks it no-show: the server says what the hotel's rule charges, the desk gives the reason. */
export function CloseBookingDialog({ kind, booking, onDone, onClose }: {
  kind: 'cancel' | 'no-show';
  booking: { recordId: string; code: string; guest: string; status?: string; version?: number; currencyCode?: string };
  onDone: () => void;
  onClose: () => void;
}) {
  const { can } = useAuth();
  const steps = useApiResource(() => reservationApi.steps(booking.recordId), [booking.recordId]);
  const step = kind === 'cancel' ? steps.data?.cancel : steps.data?.noShow;
  const [reason, setReason] = useState('');
  const [changed, setChanged] = useState(false);
  const [amount, setAmount] = useState('0');
  const [why, setWhy] = useState('');
  const [refundBy, setRefundBy] = useState('UPI / QR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const money = (value: number) => formatCurrency(value, booking.currencyCode ?? 'INR');
  const typed = Number(amount);
  const amountOk = !changed || (amount.trim() !== '' && Number.isFinite(typed) && typed >= 0);
  const charge = changed ? (amountOk ? typed : 0) : Number(step?.charge ?? 0);
  const tax = changed ? Math.round(charge * (step?.taxPercent ?? 0)) / 100 : Number(step?.tax ?? 0);
  const paid = Number(steps.data?.paid ?? 0);
  const left = Math.round((charge + tax - paid) * 100) / 100;
  const ready = !!step && !step.problem && reason.trim() !== '' && amountOk && (!changed || why.trim().length >= 3);
  const letGo = kind === 'cancel' ? LET_GO[booking.status ?? ''] : undefined;
  const plain = !!letGo && paid === 0 && charge === 0;
  const verb = letGo?.verb ?? (kind === 'cancel' ? 'Cancel booking' : 'Mark no-show');

  const run = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      const closing = {
        reason: reason.trim(),
        ...(changed ? { charge: typed, overrideReason: why.trim() } : {}),
        ...(left < 0 && can('payment.refund') && refundBy !== REFUND_LATER ? { refund: { method: refundBy } } : {}),
      };
      if (kind === 'cancel') await reservationApi.cancel(booking.recordId, closing, booking.version);
      else await reservationApi.noShow(booking.recordId, closing, booking.version);
      toast(letGo?.done ?? (kind === 'cancel' ? 'Booking cancelled' : 'Marked as no-show'), {
        detail: `${booking.code} · ${charge > 0 ? `charge ${money(charge + tax)}` : 'free of charge'}`, tone: 'success',
      });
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
      title={letGo?.title ?? (kind === 'cancel' ? 'Cancel booking?' : 'The guest did not arrive?')}
      subtitle={`${booking.code} · ${booking.guest}`}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>{letGo?.keep ?? 'Keep booking'}</Button>
          <Button variant="danger" type="button" disabled={busy || !ready} onClick={() => void run()}>{busy ? 'Saving…' : verb}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {steps.error ? <StepNotice tone="danger" text={steps.error} /> : !step ? <p className="text-label text-ink-secondary">Working out the charge…</p> : null}
        {step?.problem ? <StepNotice tone="danger" text={step.problem} /> : null}
        {step && !step.problem ? (
          <>
            {plain ? <p className="text-body text-ink-secondary">Nothing was paid, so nothing is charged or paid back.</p> : <StepNotice tone="warning" text={step.rule} />}
            {plain ? null : <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-xl border border-border bg-muted-surface p-3 text-body" aria-live="polite">
              <dt className="text-ink-secondary">Paid so far</dt>
              <dd className="tnum text-right font-medium text-ink">{money(paid)}</dd>
              <dt className="text-ink-secondary">{kind === 'cancel' ? 'Cancellation charge' : 'No-show charge'}</dt>
              <dd className="tnum text-right font-medium text-ink">{money(charge)}</dd>
              <dt className="text-ink-secondary">GST on the charge</dt>
              <dd className="tnum text-right font-medium text-ink">{money(tax)}</dd>
              <dt className="border-t border-border pt-1.5 font-semibold text-ink">{left > 0 ? 'Still to collect' : 'Pay back to the guest'}</dt>
              <dd className={`tnum border-t border-border pt-1.5 text-right font-bold ${left > 0 ? 'text-warning-text' : 'text-success-text'}`}>{money(Math.abs(left))}</dd>
            </dl>}
            <div>
              <FieldLabel htmlFor="close-reason">{letGo?.why ?? (kind === 'cancel' ? 'Why is it cancelled?' : 'Did you call the guest?')}</FieldLabel>
              <TextArea
                id="close-reason" rows={2} autoFocus maxLength={450} className="w-full" value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder={kind === 'cancel' ? 'e.g. Guest changed plans' : 'e.g. Yes, no answer at 21:15'}
              />
            </div>
            {left < 0 ? <RefundField value={refundBy} onChange={setRefundBy} /> : null}
            {plain ? null : can('stay.override') ? (
              <div className="flex flex-col gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-body text-ink">
                  <Checkbox checked={changed} onChange={(e) => setChanged(e.target.checked)} />
                  Charge a different amount, or nothing
                </label>
                {changed ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="close-charge">Charge before GST</FieldLabel>
                      <TextField id="close-charge" type="number" min="0" step="0.01" className="w-full" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </div>
                    <div>
                      <FieldLabel htmlFor="close-why">Why is it changed?</FieldLabel>
                      <TextField id="close-why" maxLength={450} className="w-full" value={why} onChange={(e) => setWhy(e.target.value)} />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : charge > 0 ? (
              <p className="flex items-center gap-1.5 text-label text-ink-secondary"><Lucide.Lock size={13} aria-hidden="true" /> Only a manager can change the charge.</p>
            ) : null}
          </>
        ) : null}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}
