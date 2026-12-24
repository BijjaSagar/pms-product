import type { ReactNode } from 'react';
import { Badge } from '../../../shared/components/ui/display';
import { Field } from '../../../shared/components/ui/controls';
import { SelectField, TextField } from '../../../shared/components/ui/primitives';
import type { Booking } from '../../../shared/services/deskApi';
import { PAYMENT_METHODS } from '../reservations/stayStep';
import type { PaymentDraft } from './deskPayment';
import { GUARANTEE_TAG, statusOf } from './deskText';

export function PageHead({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">{title}</h1>
        {subtitle ? <div className="mt-1 text-body text-ink-secondary">{subtitle}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

export function StatusTag({ status }: { status: string }) {
  const { label, tone } = statusOf(status);
  return <Badge tone={tone} size="sm">{label}</Badge>;
}

export function GuaranteeTag({ row }: { row: Pick<Booking, 'guarantee' | 'status'> }) {
  if (!row.guarantee || row.status === 'DRAFT') return null;
  const { label, tone } = GUARANTEE_TAG[row.guarantee];
  return <Badge tone={tone} size="sm">{label}</Badge>;
}

/** One line of a summary: a name on the left, its value on the right. */
export function Line({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 text-body ${strong ? 'font-bold text-ink' : 'text-ink-secondary'}`}>
      <dt>{label}</dt>
      <dd className={`min-w-0 break-words text-right ${strong ? 'tnum' : 'tnum font-semibold text-ink'}`}>{children}</dd>
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-body text-ink-secondary">{children}</p>;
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
export function ChoiceCards<T extends string>({ legend, name, options, value, onChange }: {
  legend: string; name: string; value: T; onChange: (value: T) => void;
  options: Array<{ value: T; title: string; text: string; disabled?: string }>;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="pms-label mb-2">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex gap-3 rounded-xl border p-3 ${option.disabled ? 'cursor-not-allowed border-border bg-muted-surface opacity-70' : value === option.value ? 'cursor-pointer border-primary bg-muted-surface' : 'cursor-pointer border-border bg-surface'}`}
          >
            <input type="radio" name={name} className="mt-1 flex-none accent-[var(--color-primary)]" disabled={!!option.disabled} checked={value === option.value} onChange={() => onChange(option.value)} />
            <span className="min-w-0">
              <span className="block text-body font-semibold text-ink">{option.title}</span>
              <span className="block text-label text-ink-secondary">{option.disabled || option.text}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
