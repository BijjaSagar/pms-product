import { useState } from 'react';
import type { FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { BulkUpdateInput, RatePlan, RestrictionInput } from '../../../../shared/services/rateApi';
import { shiftDate } from '../../../../shared/utils/date';
import { toast } from '../../../../shared/utils/toast';
import { WEEK_DAYS, parseAmount } from './data';

interface Props {
  propertyId: string;
  plans: RatePlan[];
  categories: Array<{ id: string; name: string }>;
  canEdit: boolean;
}

type PriceMode = 'none' | 'set' | 'adjust';
/** A tri-state rule: leave as it is, switch it on, or switch it off. */
type FlagChoice = 'keep' | 'on' | 'off';
const FLAGS = [
  { key: 'stopSell', label: 'Stop sell' },
  { key: 'closedToArrival', label: 'Closed to arrival' },
  { key: 'closedToDeparture', label: 'Closed to departure' },
] as const;

/**
 * Changes many days at once: for the chosen plans, categories and weekdays over a date range, sets a price or moves
 * the current price by a percentage, and sets stay rules or closures. At most 366 days.
 */
export function BulkUpdatePanel({ propertyId, plans, categories, canEdit }: Props) {
  const [from, setFrom] = useState(BUSINESS_DATE);
  const [to, setTo] = useState(shiftDate(BUSINESS_DATE, 29));
  const [planIds, setPlanIds] = useState<string[]>(() => plans.filter((plan) => plan.isActive && plan.kind !== 'DERIVED').map((plan) => plan.id));
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [weekdays, setWeekdays] = useState<number[]>(WEEK_DAYS.map((day) => day.iso));
  const [priceMode, setPriceMode] = useState<PriceMode>('adjust');
  const [amount, setAmount] = useState('');
  const [adjustPct, setAdjustPct] = useState('10');
  const [minStay, setMinStay] = useState('');
  const [maxStay, setMaxStay] = useState('');
  const [flags, setFlags] = useState<Record<(typeof FLAGS)[number]['key'], FlagChoice>>({ stopSell: 'keep', closedToArrival: 'keep', closedToDeparture: 'keep' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!from || !to || to < from) return setError('Choose a valid date range.');
    if (planIds.length === 0) return setError('Choose at least one rate plan.');
    if (weekdays.length === 0) return setError('Choose at least one weekday.');
    const body: BulkUpdateInput = { from, to, planIds, ...(categoryIds.length ? { roomCategoryIds: categoryIds } : {}), ...(weekdays.length < 7 ? { weekdays } : {}) };
    if (priceMode === 'set') {
      const value = parseAmount(amount);
      if (value === null) return setError('Enter the price to set.');
      body.price = { set: { amount: value } };
    } else if (priceMode === 'adjust') {
      const pct = Number(adjustPct);
      if (adjustPct.trim() === '' || !Number.isFinite(pct) || pct < -90 || pct > 500) return setError('The adjustment must be between -90% and 500%.');
      body.price = { adjustPct: pct };
    }
    const restriction: RestrictionInput = {};
    for (const [key, text] of [['minStay', minStay], ['maxStay', maxStay]] as const) {
      if (text.trim() === '') continue;
      const value = Number(text);
      if (!Number.isInteger(value) || value < 1 || value > 365) return setError('Stay lengths are 1 to 365 nights.');
      restriction[key] = value;
    }
    for (const { key } of FLAGS) if (flags[key] !== 'keep') restriction[key] = flags[key] === 'on';
    if (Object.keys(restriction).length > 0) body.restriction = restriction;
    if (!body.price && !body.restriction) return setError('Choose a price change or a rule to apply.');

    setError('');
    setSaving(true);
    try {
      const result = await rateApi.bulkUpdate(propertyId, body);
      toast('Bulk update applied', { detail: `${result.updated} day${result.updated === 1 ? '' : 's'} changed`, tone: 'success' });
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) {
    return <p className="px-4 py-12 text-center text-label text-ink-muted">Only the owner and the Property Admin can make bulk changes.</p>;
  }

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby="bulk-update-title">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
          <Lucide.Zap size={18} strokeWidth={2.4} />
        </div>
        <div className="min-w-0">
          <h2 id="bulk-update-title" className="text-title font-bold tracking-tight text-ink">Bulk Rate Update</h2>
          <p className="mt-0.5 text-label text-ink-muted">Change prices and rules for many days at once. Derived plans follow their parent, so change the parent.</p>
        </div>
      </div>

      <form onSubmit={(event) => void submit(event)} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3 xs:grid-cols-2">
            <Field label="From" required>
              <TextField type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="To" required>
              <TextField type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="pms-label mb-2">Weekdays</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {WEEK_DAYS.map((day) => (
                <Checkbox key={day.iso} label={day.label} checked={weekdays.includes(day.iso)} onChange={() => setWeekdays((current) => toggle(current, day.iso))} />
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="pms-label mb-2">Rate plans</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {plans.map((plan) => (
                <Checkbox key={plan.id} label={`${plan.name} (${plan.code})${plan.isActive ? '' : ' · inactive'}`} checked={planIds.includes(plan.id)} onChange={() => setPlanIds((current) => toggle(current, plan.id))} />
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="pms-label mb-2">Room categories</legend>
            <p className="pms-helper -mt-1">None ticked means every category each plan sells.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <Checkbox key={category.id} label={category.name} checked={categoryIds.includes(category.id)} onChange={() => setCategoryIds((current) => toggle(current, category.id))} />
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Price">
              <SelectField value={priceMode} onChange={(event) => setPriceMode(event.target.value as PriceMode)}>
                <option value="adjust">Move by a percentage</option>
                <option value="set">Set a price</option>
                <option value="none">Leave prices as they are</option>
              </SelectField>
            </Field>
            {priceMode === 'set' ? (
              <Field label="Price per night" hint="For the base occupancy.">
                <TextField type="number" inputMode="decimal" min={0} step={50} value={amount} onChange={(event) => setAmount(event.target.value)} />
              </Field>
            ) : priceMode === 'adjust' ? (
              <Field label="Adjustment (%)" hint="Applied to each day's current price.">
                <TextField type="number" inputMode="decimal" min={-90} max={500} step={0.5} value={adjustPct} onChange={(event) => setAdjustPct(event.target.value)} />
              </Field>
            ) : null}
            <Field label="Minimum stay" hint="Nights; blank keeps it.">
              <TextField type="number" min={1} max={365} value={minStay} onChange={(event) => setMinStay(event.target.value)} placeholder="No change" />
            </Field>
            <Field label="Maximum stay" hint="Nights; blank keeps it.">
              <TextField type="number" min={1} max={365} value={maxStay} onChange={(event) => setMaxStay(event.target.value)} placeholder="No change" />
            </Field>
            {FLAGS.map(({ key, label }) => (
              <Field key={key} label={label}>
                <SelectField value={flags[key]} onChange={(event) => setFlags((current) => ({ ...current, [key]: event.target.value as FlagChoice }))}>
                  <option value="keep">No change</option>
                  <option value="on">Switch on</option>
                  <option value="off">Switch off</option>
                </SelectField>
              </Field>
            ))}
          </div>
          {error ? <p className="text-label font-medium text-danger-text" role="alert">{error}</p> : null}
        </div>

        <aside className="flex flex-col justify-between gap-4 rounded-card border border-border bg-muted-surface p-4">
          <div>
            <span className="flex h-10 w-10 items-center justify-center rounded-control bg-primary/10 text-primary"><Lucide.Info size={18} /></span>
            <h3 className="mt-3 text-title font-semibold text-ink">How it applies</h3>
            <p className="mt-1 text-label leading-relaxed text-ink-secondary">
              Every chosen day gets its own price and rules, which win over the base price and seasons. A percentage moves the price each day has now, season included.
            </p>
          </div>
          <Button variant="primary" type="submit" disabled={saving} className="w-full" icon={saving ? <Lucide.Loader2 size={15} className="animate-spin" /> : <Lucide.Check size={15} />}>
            Apply update
          </Button>
        </aside>
      </form>
    </section>
  );
}
