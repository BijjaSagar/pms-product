import { useState } from 'react';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { Category, Employee, EntryKind, Party } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { toast } from '../../../shared/utils/toast';
import { KIND, PARTY_OPTIONS, money, parseAmount } from './pettyCashFormat';

/**
 * One form for the three kinds. Cash in: where it came from (a sale, an employee, a bank withdrawal). Cash out: who
 * it was handed to (an employee, the bank). Expense: its category. Each gets the date, a description and the amount;
 * the number is given by the server when it is saved.
 */
export function EntryDialog({
  kind,
  onClose,
  onSaved,
  propertyId,
  currency,
  today,
  balance,
  nextNumber,
  categories,
  employees,
}: {
  kind: EntryKind;
  onClose: () => void;
  onSaved: () => void;
  propertyId: string;
  currency: string;
  today: string;
  /** Cash in hand, "1234.50". */
  balance: string;
  nextNumber: string;
  categories: Category[];
  employees: Employee[] | null;
}) {
  const [date, setDate] = useState(today);
  const [party, setParty] = useState<Party | ''>(kind === 'CASH_IN' ? 'SALE' : '');
  const [employeeId, setEmployeeId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [rawAmount, setRawAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per filled-in form, so pressing Save again after a dropped connection records it once.
  const [key] = useState(() => crypto.randomUUID());

  const value = parseAmount(rawAmount);
  const takesCash = kind !== 'CASH_IN';
  const tooMuch = takesCash && value !== null && value > Number(balance);

  const save = async () => {
    if (kind !== 'EXPENSE' && !party) return setError(kind === 'CASH_IN' ? 'Choose where the cash came from.' : 'Choose who the cash was handed to.');
    if (party === 'EMPLOYEE' && !employeeId) return setError('Choose the employee.');
    if (kind === 'EXPENSE' && !categoryId) return setError('Choose a category.');
    if (description.trim().length < 2) return setError('Add a short description.');
    if (value === null || value <= 0) return setError('Enter an amount more than zero.');
    if (tooMuch) return setError(`There is only ${money(balance, currency)} in hand.`);
    setBusy(true);
    setError(null);
    try {
      const saved = await pettyCashApi.create(propertyId, {
        kind,
        date,
        party: kind === 'EXPENSE' ? undefined : (party as Party),
        employeeId: party === 'EMPLOYEE' ? employeeId : undefined,
        categoryId: kind === 'EXPENSE' ? categoryId : undefined,
        description: description.trim(),
        amount: value,
      }, key);
      toast(`${saved.code} saved`, { detail: `${KIND[kind].label} of ${money(saved.amount, currency)}.`, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const partyLabel = kind === 'CASH_IN' ? 'Received from' : 'Handed over to';
  return (
    <Modal
      open
      onClose={onClose}
      title={`New ${KIND[kind].label}`}
      subtitle={takesCash ? `Cash in hand: ${money(balance, currency)}.` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" required>
          <TextField type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={kind === 'EXPENSE' ? 'Expense no.' : `${KIND[kind].label} no.`} hint="Given when you save.">
          <p className="tnum pms-input flex min-h-[34px] items-center text-ink-secondary md:min-h-[32px]">{nextNumber}</p>
        </Field>

        {kind === 'EXPENSE' ? (
          <Field label="Category" required className="sm:col-span-2">
            <SelectField value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Choose…</option>
              {categories.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          </Field>
        ) : (
          <>
            <Field label={partyLabel} required>
              <SelectField value={party} onChange={(e) => { setParty(e.target.value as Party | ''); setEmployeeId(''); }}>
                {kind === 'CASH_OUT' ? <option value="">Choose…</option> : null}
                {PARTY_OPTIONS[kind].map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </SelectField>
            </Field>
            {party === 'EMPLOYEE' ? (
              <Field label="Employee" required>
                <SelectField value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">{employees === null ? 'Loading…' : 'Choose…'}</option>
                  {(employees ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.department ? ` · ${p.department}` : ''}</option>)}
                </SelectField>
              </Field>
            ) : null}
          </>
        )}

        <Field label="Description" required className="sm:col-span-2">
          <TextArea rows={2} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={`Amount (${currency})`} required error={tooMuch ? `More than the ${money(balance, currency)} in hand.` : undefined}>
          <TextField inputMode="decimal" value={rawAmount} onChange={(e) => setRawAmount(e.target.value)} placeholder="0.00" className="tnum" />
        </Field>
      </div>
      {error ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{error}</p> : null}
    </Modal>
  );
}
