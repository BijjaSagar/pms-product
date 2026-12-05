import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { Category } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { toast } from '../../../shared/utils/toast';
import { money, parseAmount } from './pettyCashFormat';

/** A short form, usable on a phone: what the cash is for, how much, and an optional photo of a quote. */
export function RaiseRequestDialog({
  open,
  onClose,
  onRaised,
  propertyId,
  currency,
  voucherLimit,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  onRaised: () => void;
  propertyId: string;
  currency: string;
  voucherLimit: string | null;
  categories: Category[];
}) {
  const [purpose, setPurpose] = useState('');
  const [rawAmount, setRawAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per filled-in form, so pressing Send again after a dropped connection does not ask twice.
  const [key, setKey] = useState(() => crypto.randomUUID());

  const value = parseAmount(rawAmount);
  const aboveLimit = value !== null && voucherLimit !== null && value > Number(voucherLimit);

  const reset = () => {
    setPurpose('');
    setRawAmount('');
    setCategoryId('');
    setNotes('');
    setFile(null);
    setError(null);
    setKey(crypto.randomUUID());
  };

  const submit = async () => {
    if (purpose.trim().length < 3) return setError('Say what the cash is for.');
    if (value === null || value <= 0) return setError('Enter an amount more than zero.');
    setBusy(true);
    setError(null);
    try {
      const made = await pettyCashApi.raise(propertyId, { purpose: purpose.trim(), amount: value, expenseCategoryId: categoryId || undefined, notes: notes.trim() || undefined }, key);
      if (file) {
        await pettyCashApi.attach(propertyId, made.id, 'REQUEST', file).catch((cause: unknown) =>
          toast('The request was sent, but the photo was not', { detail: displayError(cause), tone: 'warning' }),
        );
      }
      toast(`Request ${made.code} sent`, {
        detail: made.status === 'PENDING_OWNER' ? 'It is above the voucher limit, so the owner decides it.' : 'The Property Admin will look at it.',
        tone: 'success',
      });
      reset();
      onRaised();
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ask for petty cash"
      subtitle="Bring back the bill and any change after you buy."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy} icon={<Lucide.Send size={14} />}>
            {busy ? 'Sending…' : 'Send request'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What is it for?" required className="sm:col-span-2">
          <TextField value={purpose} maxLength={200} onChange={(e) => setPurpose(e.target.value)} placeholder="Bulbs for room 101" />
        </Field>
        <Field
          label={`Amount (${currency})`}
          required
          hint={voucherLimit ? `Up to ${money(voucherLimit, currency)} the Property Admin approves.` : undefined}
          error={aboveLimit ? 'Above the voucher limit: the owner will decide.' : undefined}
        >
          <TextField inputMode="decimal" value={rawAmount} onChange={(e) => setRawAmount(e.target.value)} placeholder="0.00" className="tnum" />
        </Field>
        <Field label="Category">
          <SelectField value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Not sure yet</option>
            {categories.filter((c) => c.isActive).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </SelectField>
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <TextArea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <Field label="Photo of a quote (optional)" hint="JPEG, PNG, WebP or PDF, up to 5 MB." className="sm:col-span-2">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            capture="environment"
            className="pms-input min-h-[34px] md:min-h-[32px] py-1"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
      </div>
      {error ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{error}</p> : null}
    </Modal>
  );
}
