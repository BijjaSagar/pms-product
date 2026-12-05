import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import type { Category, SettleInput, Voucher } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { todayIso } from '../../../shared/utils/date';
import { money, parseAmount } from './pettyCashFormat';

/**
 * The bill and the change returned for cash that was paid out. With `correcting`, the same form writes a new voucher
 * that replaces a settled one, and asks why.
 */
export function SettleDialog({
  open,
  onClose,
  onSave,
  paid,
  currency,
  categories,
  correcting,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (input: SettleInput & { reason?: string }) => Promise<void>;
  /** The cash paid out on the request, "1234.50". */
  paid: string;
  currency: string;
  categories: Category[];
  correcting?: Voucher | null;
}) {
  const [bill, setBill] = useState(correcting?.billAmount ?? paid);
  const [categoryId, setCategoryId] = useState(correcting?.expenseCategoryId ?? '');
  const [vendor, setVendor] = useState(correcting?.vendorName ?? '');
  const [reference, setReference] = useState(correcting?.billReference ?? '');
  const [billDate, setBillDate] = useState(correcting?.billDate ?? todayIso());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const billValue = parseAmount(bill);
  const paidValue = Number(paid);
  // The change is whatever of the cash was not spent; a bill above the cash is a new request.
  const change = billValue === null ? null : Math.round((paidValue - billValue) * 100) / 100;

  const save = async () => {
    if (billValue === null) return setError('Enter the bill amount.');
    if (change === null || change < 0) return setError(`The bill is more than the ${money(paid, currency)} paid out. Raise a new request for the difference.`);
    if (!categoryId) return setError('Choose an expense category.');
    if (correcting && reason.trim().length < 3) return setError('Say why the voucher is corrected.');
    setBusy(true);
    setError(null);
    try {
      await onSave({
        billAmount: billValue,
        changeReturned: change,
        expenseCategoryId: categoryId,
        vendorName: vendor.trim() || undefined,
        billReference: reference.trim() || undefined,
        billDate,
        reason: correcting ? reason.trim() : undefined,
      });
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const usable = categories.filter((c) => c.isActive || c.id === categoryId);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={correcting ? `Correct ${correcting.code}` : 'Settle with the bill'}
      subtitle={correcting ? 'The voucher stays as it was. A new voucher replaces it, and the difference goes to the ledger.' : `Cash paid out: ${money(paid, currency)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : correcting ? 'Save correction' : 'Settle'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Bill amount (${currency})`} required>
          <TextField inputMode="decimal" value={bill} onChange={(e) => setBill(e.target.value)} className="tnum" />
        </Field>
        <Field label="Change returned">
          <p className={`tnum pms-input flex min-h-[34px] items-center md:min-h-[32px] ${change !== null && change < 0 ? 'text-danger-text' : 'text-ink'}`} aria-live="polite">
            {change === null ? '—' : money(change.toFixed(2), currency)}
          </p>
        </Field>
        <Field label="Expense category" required>
          <SelectField value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Choose…</option>
            {usable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </Field>
        <Field label="Bill date" required>
          <TextField type="date" value={billDate} max={todayIso()} onChange={(e) => setBillDate(e.target.value)} />
        </Field>
        <Field label="Shop or vendor">
          <TextField value={vendor} maxLength={150} onChange={(e) => setVendor(e.target.value)} />
        </Field>
        <Field label="Bill number">
          <TextField value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} />
        </Field>
        {correcting ? (
          <Field label="Why is it corrected?" required className="sm:col-span-2">
            <TextArea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        ) : null}
      </div>
      {error ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{error}</p> : null}
    </Modal>
  );
}
