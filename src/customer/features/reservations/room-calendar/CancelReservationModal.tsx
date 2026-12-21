import { useState } from 'react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, FieldLabel, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { formatCurrency } from '../../../../shared/utils/currency';
import type { CancellationCharge } from '../../../../shared/services/reservationApi';

/** Asks why a booking is being cancelled, and whether the guest is charged for it. */
export function CancelReservationModal({
  subtitle,
  paid,
  currencyCode = 'INR',
  saving,
  onConfirm,
  onClose,
}: {
  subtitle: string;
  /** What the guest has paid so far. */
  paid: number;
  currencyCode?: string;
  saving: boolean;
  onConfirm: (reason: string, charge: CancellationCharge) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [free, setFree] = useState<boolean | null>(null);
  const [amount, setAmount] = useState('');
  const fee = Number(amount);
  const amountOk = Number.isFinite(fee) && fee > 0;
  const money = (value: number) => formatCurrency(value, currencyCode);
  const charged = free === false && amountOk ? fee : 0;
  const refund = Math.max(0, paid - charged);
  const stillOwed = Math.max(0, charged - paid);
  const ready = reason.trim() !== '' && free !== null && (free || amountOk);

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title="Cancel booking?"
      subtitle={subtitle}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            Keep booking
          </Button>
          <Button
            variant="danger"
            disabled={saving || !ready}
            onClick={() => onConfirm(reason.trim(), free ? { free: true } : { free: false, amount: fee })}
          >
            {saving ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="pms-label mb-1">Is this cancellation free of charge?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([{ value: true, label: 'Free of cost' }, { value: false, label: 'With charges' }] as const).map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={free === option.value}
                disabled={saving}
                onClick={() => setFree(option.value)}
                className={`min-h-10 cursor-pointer rounded-lg border px-3 text-body font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
                  free === option.value ? 'border-primary bg-soft text-ink' : 'border-border bg-surface text-ink-secondary hover:bg-soft'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {free === false ? (
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="cancel-charge">Cancellation charge</FieldLabel>
              <TextField
                id="cancel-charge"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={amount}
                disabled={saving}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount to charge the guest"
              />
            </div>
          ) : null}
        </fieldset>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-xl border border-border bg-soft p-3 text-body" aria-live="polite">
          <dt className="text-ink-secondary">Paid so far</dt>
          <dd className="tnum text-right font-medium text-ink">{money(paid)}</dd>
          <dt className="text-ink-secondary">Cancellation charge</dt>
          <dd className="tnum text-right font-medium text-ink">{free === null ? '—' : money(charged)}</dd>
          <dt className="border-t border-border pt-1.5 font-semibold text-ink">Refund to the guest</dt>
          <dd className="tnum border-t border-border pt-1.5 text-right font-bold text-success-text">{free === null ? '—' : money(refund)}</dd>
          {stillOwed > 0 ? (
            <dd className="col-span-2 text-label text-warning-text">The charge is more than was paid. The guest still owes {money(stillOwed)}.</dd>
          ) : null}
        </dl>
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="cancel-reason">Why is this booking being cancelled?</FieldLabel>
          <TextArea
            id="cancel-reason"
            rows={3}
            autoFocus
            maxLength={450}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Guest changed plans"
          />
          <p className="text-label text-ink-secondary">The room is freed for these dates. This cannot be undone.</p>
        </div>
      </div>
    </Modal>
  );
}
