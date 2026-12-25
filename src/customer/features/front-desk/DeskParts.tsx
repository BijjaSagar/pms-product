import type { ReactNode } from 'react';
import { Badge } from '../../../shared/components/ui/display';
import { Field, RadioChoices } from '../../../shared/components/ui/controls';
import { SelectField, TextField } from '../../../shared/components/ui/primitives';
import type { Booking } from '../../../shared/services/deskApi';
import { PAYMENT_METHODS } from '../reservations/stayStep';
import type { PaymentDraft } from './deskPayment';
import { GUARANTEE_TAG, statusOf } from './deskText';

export function StatusTag({ status }: { status: string }) {
  const { label, tone } = statusOf(status);
  return <Badge tone={tone}>{label}</Badge>;
}

export function GuaranteeTag({ row }: { row: Pick<Booking, 'guarantee' | 'status'> }) {
  if (!row.guarantee || row.status === 'DRAFT') return null;
  const { label, tone } = GUARANTEE_TAG[row.guarantee];
  return <Badge tone={tone}>{label}</Badge>;
}

/** One line of a summary: a name on the left, its value on the right. */
export function Line({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-2 text-body ${strong ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>
      <dt>{label}</dt>
      <dd className={`min-w-0 break-words text-right ${strong ? 'tnum' : 'tnum font-medium text-ink'}`}>{children}</dd>
    </div>
  );
}

export function PaymentFields({ value, onChange, hint }: { value: PaymentDraft; onChange: (value: PaymentDraft) => void; hint?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Amount" hint={hint}>
        <TextField type="number" inputMode="decimal" min={0} step="0.01" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} />
      </Field>
      <Field label="How">
        <SelectField value={value.method} onChange={(e) => onChange({ ...value, method: e.target.value })}>
          {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
        </SelectField>
      </Field>
      <Field label="Reference" required={value.method !== 'Cash'} hint={value.method === 'Cash' ? 'Not needed for cash' : 'The number on the slip or in the app'}>
        <TextField maxLength={100} value={value.reference} onChange={(e) => onChange({ ...value, reference: e.target.value })} />
      </Field>
    </div>
  );
}

/** Choices as cards: the whole card is the target, on a phone too. */
export function ChoiceCards<T extends string>({ legend, options, value, onChange }: {
  legend: string; value: T; onChange: (value: T) => void;
  options: Array<{ value: T; title: string; text: string; disabled?: string }>;
}) {
  return (
    <RadioChoices
      cards
      label={legend}
      value={value}
      onChange={onChange}
      className="sm:grid-cols-2"
      options={options.map((option) => ({ value: option.value, title: option.title, text: option.disabled || option.text, disabled: !!option.disabled }))}
    />
  );
}
