import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { toast } from '../../../shared/utils/toast';
import { money, parseAmount } from './pettyCashFormat';

/** Today's count against the book balance. A difference needs a note, and is booked so the book matches the cash. */
export function CountCashDialog({
  open,
  onClose,
  onCounted,
  propertyId,
  book,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  onCounted: () => void;
  propertyId: string;
  book: string;
  currency: string;
}) {
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = parseAmount(counted);
  const variance = value === null ? null : Math.round((value - Number(book)) * 100) / 100;

  const save = async () => {
    if (value === null) return setError('Enter the cash you counted.');
    if (variance !== 0 && !note.trim()) return setError('The count does not match the book. Add a note that explains the difference.');
    setBusy(true);
    setError(null);
    try {
      await pettyCashApi.count(propertyId, { countedAmount: value, note: note.trim() || undefined });
      toast('Cash counted', { detail: variance === 0 ? 'It matches the book.' : `Difference of ${money(String(variance), currency)} recorded.`, tone: variance === 0 ? 'success' : 'warning' });
      setCounted('');
      setNote('');
      onCounted();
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
      title="Count the cash"
      subtitle="Count the notes and coins in the box, then enter the total."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save count'}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={`Counted (${currency})`} required>
          <TextField inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} className="tnum" autoFocus />
        </Field>
        <Field label="Book balance">
          <p className="tnum pms-input flex min-h-[34px] items-center md:min-h-[32px] text-ink">{money(book, currency)}</p>
        </Field>
        <Field label="Difference">
          <p className={`tnum pms-input flex min-h-[34px] items-center md:min-h-[32px] ${variance ? 'text-danger-text' : 'text-ink'}`} aria-live="polite">
            {variance === null ? '—' : money(String(variance), currency)}
          </p>
        </Field>
        <Field label="Note" required={variance !== null && variance !== 0} className="sm:col-span-3">
          <TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Needed when the count does not match" />
        </Field>
      </div>
      {error ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{error}</p> : null}
    </Modal>
  );
}
