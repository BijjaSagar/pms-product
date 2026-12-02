import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { Promotion, RatePlan } from '../../../../shared/services/rateApi';
import { shiftDate } from '../../../../shared/utils/date';
import { toast } from '../../../../shared/utils/toast';
import { parseAmount } from './data';

interface Props {
  propertyId: string;
  promotion: Promotion | null;
  plans: RatePlan[];
  onClose: () => void;
  onSaved: () => void;
}

/** Adds a promotion or changes one: the discount, the stay dates, an optional booking window and minimum stay, and its plans. */
export function PromotionDialog({ propertyId, promotion, plans, onClose, onSaved }: Props) {
  const [name, setName] = useState(promotion?.name ?? '');
  const [discountKind, setDiscountKind] = useState<Promotion['discountKind']>(promotion?.discountKind ?? 'PERCENT');
  const [value, setValue] = useState(promotion ? String(Number(promotion.value)) : '10');
  const [stayFrom, setStayFrom] = useState(promotion?.stayFrom ?? BUSINESS_DATE);
  const [stayTo, setStayTo] = useState(promotion?.stayTo ?? shiftDate(BUSINESS_DATE, 30));
  const [bookFrom, setBookFrom] = useState(promotion?.bookFrom ?? '');
  const [bookTo, setBookTo] = useState(promotion?.bookTo ?? '');
  const [minNights, setMinNights] = useState(promotion?.minNights ? String(promotion.minNights) : '');
  const [ratePlanIds, setRatePlanIds] = useState<string[]>(promotion?.ratePlanIds ?? plans.filter((plan) => plan.isActive).map((plan) => plan.id));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const amount = parseAmount(value);
    if (name.trim().length < 2) return setError('Enter a promotion name.');
    if (amount === null || amount <= 0 || (discountKind === 'PERCENT' && amount > 100)) return setError(discountKind === 'PERCENT' ? 'The discount is 0.01% to 100%.' : 'Enter the amount off each night.');
    if (!stayFrom || !stayTo || stayTo < stayFrom) return setError('Choose a valid stay range.');
    if (bookFrom && bookTo && bookTo < bookFrom) return setError('The booking window ends before it starts.');
    const nights = minNights.trim() === '' ? null : Number(minNights);
    if (nights !== null && (!Number.isInteger(nights) || nights < 1 || nights > 365)) return setError('The minimum stay is 1 to 365 nights.');
    if (ratePlanIds.length === 0) return setError('Choose at least one rate plan.');
    setError('');
    setSaving(true);
    const body = { name: name.trim(), discountKind, value: amount, stayFrom, stayTo, bookFrom: bookFrom || null, bookTo: bookTo || null, minNights: nights, ratePlanIds };
    try {
      if (promotion) await rateApi.updatePromotion(propertyId, promotion.id, body);
      else await rateApi.createPromotion(propertyId, body);
      toast(promotion ? 'Promotion saved' : 'Promotion added', { detail: body.name, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={promotion ? `Edit ${promotion.name}` : 'Add promotion'}
      subtitle="A quote takes the best promotion that fits the stay and the booking date."
      wide
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="button" onClick={() => void save()} disabled={saving} icon={<Lucide.Check size={14} />}>
            {promotion ? 'Save promotion' : 'Add promotion'}
          </Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required className="sm:col-span-2">
          <TextField autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="e.g. Early bird" />
        </Field>
        <Field label="Discount" required>
          <SelectField value={discountKind} onChange={(event) => setDiscountKind(event.target.value as Promotion['discountKind'])}>
            <option value="PERCENT">Percentage off</option>
            <option value="AMOUNT">Amount off each night</option>
          </SelectField>
        </Field>
        <Field label={discountKind === 'PERCENT' ? 'Percentage' : 'Amount'} required>
          <TextField type="number" inputMode="decimal" min={0.01} max={discountKind === 'PERCENT' ? 100 : undefined} step={discountKind === 'PERCENT' ? 1 : 50} value={value} onChange={(event) => setValue(event.target.value)} />
        </Field>
        <Field label="Stay from" required>
          <TextField type="date" value={stayFrom} onChange={(event) => setStayFrom(event.target.value)} />
        </Field>
        <Field label="Stay to" required>
          <TextField type="date" value={stayTo} min={stayFrom} onChange={(event) => setStayTo(event.target.value)} />
        </Field>
        <Field label="Book from" hint="Blank: any time.">
          <TextField type="date" value={bookFrom} onChange={(event) => setBookFrom(event.target.value)} />
        </Field>
        <Field label="Book to" hint="Blank: any time.">
          <TextField type="date" value={bookTo} min={bookFrom || undefined} onChange={(event) => setBookTo(event.target.value)} />
        </Field>
        <Field label="Minimum nights" hint="Blank: any length.">
          <TextField type="number" min={1} max={365} value={minNights} onChange={(event) => setMinNights(event.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="pms-label mb-2">Rate plans</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {plans.map((plan) => (
              <Checkbox
                key={plan.id}
                label={`${plan.name} (${plan.code})`}
                checked={ratePlanIds.includes(plan.id)}
                onChange={() => setRatePlanIds((current) => (current.includes(plan.id) ? current.filter((id) => id !== plan.id) : [...current, plan.id]))}
              />
            ))}
          </div>
        </fieldset>
      </div>
      {error && <p className="mt-3 text-label font-medium text-danger-text" role="alert">{error}</p>}
    </Modal>
  );
}
