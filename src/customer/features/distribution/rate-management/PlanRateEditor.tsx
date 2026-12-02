import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, IconButton, TextField } from '../../../../shared/components/ui/primitives';
import { displayError } from '../../../../shared/services/errors';
import { rateApi } from '../../../../shared/services/rateApi';
import type { RatePlan } from '../../../../shared/services/rateApi';
import { shiftDate } from '../../../../shared/utils/date';
import { inputClass } from '../../../../shared/utils/styling';
import { toast } from '../../../../shared/utils/toast';
import { WEEK_DAYS, formatPct, parseAmount } from './data';
import { PlanKindBadge } from './PlanKindBadge';

interface Props {
  propertyId: string;
  plan: RatePlan;
  plans: RatePlan[];
  canEdit: boolean;
  onBack: () => void;
  onEditPlan: () => void;
  onSaved: () => void;
}

const HEAD = 'border border-border bg-muted-surface px-3 py-2 text-left font-semibold text-ink';
const CELL = 'border border-border px-3 py-1 text-ink-secondary';
const RATE_INPUT = inputClass('tnum min-h-[34px] w-full min-w-[84px] md:min-h-[32px] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none');

const OCCUPANCIES = [
  { field: 'baseAmount', label: 'Base' },
  { field: 'singleAmount', label: 'Single' },
  { field: 'extraAdultAmount', label: 'Extra adult' },
  { field: 'extraChildAmount', label: 'Extra child' },
] as const;
type OccupancyField = (typeof OCCUPANCIES)[number]['field'];

const text = (amount: string | null) => (amount === null ? '' : String(Number(amount)));

/**
 * The prices of one plan: the base price of each category by occupancy, and, day-wise, a price per weekday over a
 * date range (saved as prices for those days, which win over the base and any season).
 */
export function PlanRateEditor({ propertyId, plan, plans, canEdit, onBack, onEditPlan, onSaved }: Props) {
  const initial = () =>
    Object.fromEntries(plan.categories.map((c) => [c.roomCategoryId, Object.fromEntries(OCCUPANCIES.map(({ field }) => [field, text(c[field])]))])) as Record<string, Record<OccupancyField, string>>;
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dayWise, setDayWise] = useState(false);
  const [from, setFrom] = useState(BUSINESS_DATE);
  const [to, setTo] = useState(shiftDate(BUSINESS_DATE, 89));
  const [dayPrices, setDayPrices] = useState<Record<string, string>>({});
  const parent = plans.find((candidate) => candidate.id === plan.derivedFromId);
  const derived = plan.kind === 'DERIVED';

  const setCell = (categoryId: string, field: OccupancyField, value: string) => {
    setDraft((current) => ({ ...current, [categoryId]: { ...current[categoryId]!, [field]: value } }));
    setDirty(true);
  };

  const saveBase = async () => {
    const categories = [];
    for (const c of plan.categories) {
      const row = draft[c.roomCategoryId]!;
      const baseAmount = parseAmount(row.baseAmount);
      if (baseAmount === null) {
        toast('Enter a base price', { detail: c.roomCategoryName, tone: 'warning' });
        return;
      }
      categories.push({
        roomCategoryId: c.roomCategoryId,
        baseAmount,
        singleAmount: parseAmount(row.singleAmount),
        extraAdultAmount: parseAmount(row.extraAdultAmount),
        extraChildAmount: parseAmount(row.extraChildAmount),
      });
    }
    setSaving(true);
    try {
      await rateApi.updatePlan(propertyId, plan.id, { categories });
      toast('Prices saved', { detail: plan.name, tone: 'success' });
      setDirty(false);
      onSaved();
    } catch (cause) {
      toast('Could not save the prices', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  /** One bulk change per category and price, covering the weekdays that share it. */
  const applyDayPrices = async () => {
    if (!from || !to || to < from) {
      toast('Choose a valid date range', { tone: 'warning' });
      return;
    }
    const changes: Array<{ categoryId: string; amount: number; weekdays: number[] }> = [];
    for (const c of plan.categories) {
      const byAmount = new Map<number, number[]>();
      for (const day of WEEK_DAYS) {
        const amount = parseAmount(dayPrices[`${c.roomCategoryId}|${day.iso}`] ?? '');
        if (amount !== null) byAmount.set(amount, [...(byAmount.get(amount) ?? []), day.iso]);
      }
      for (const [amount, weekdays] of byAmount) changes.push({ categoryId: c.roomCategoryId, amount, weekdays });
    }
    if (changes.length === 0) {
      toast('Enter a price for at least one weekday', { tone: 'warning' });
      return;
    }
    setSaving(true);
    try {
      for (const change of changes) {
        await rateApi.bulkUpdate(propertyId, { from, to, weekdays: change.weekdays, planIds: [plan.id], roomCategoryIds: [change.categoryId], price: { set: { amount: change.amount } } });
      }
      toast('Day prices applied', { detail: `${plan.name} · ${from} to ${to}`, tone: 'success' });
      setDayPrices({});
    } catch (cause) {
      toast('Could not apply the day prices', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="plan-rates-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <IconButton variant="ghost" type="button" onClick={onBack} aria-label="Back to plans" title="Back to plans">
            <Lucide.ArrowLeft size={16} />
          </IconButton>
          <h2 id="plan-rates-title" className="truncate text-title font-bold text-ink">{plan.name}</h2>
          <span role="img" aria-label={`Colour ${plan.color}`} className="h-5 w-5 flex-none rounded" style={{ background: plan.color }} />
          <PlanKindBadge kind={plan.kind} />
          {canEdit ? (
            <IconButton variant="ghost" type="button" onClick={onEditPlan} aria-label={`Edit ${plan.name} details`} title="Edit name and colour">
              <Lucide.Pencil size={15} />
            </IconButton>
          ) : null}
        </div>
        {canEdit && !derived ? (
          <Button variant="primary" type="button" disabled={!dirty || saving} onClick={() => void saveBase()} icon={<Lucide.Check size={14} />}>
            Save prices
          </Button>
        ) : null}
      </div>
      <p className="text-label text-ink-secondary">
        {plan.code} · {plan.mealPlanName}
        {derived ? ` · follows ${parent?.name ?? 'another plan'} ${formatPct(plan.adjustmentPct)}` : ''}
      </p>

      {derived ? (
        <p role="note" className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg p-3 text-label text-info-text">
          <Lucide.Info size={15} className="mt-px flex-none" aria-hidden="true" />
          <span>
            This plan has no prices of its own: each night is {parent?.name ?? 'the plan it follows'} {formatPct(plan.adjustmentPct)}. Change the adjustment under Rate Planner › Rate plans, or set prices for single days under Restrictions Rule.
          </span>
        </p>
      ) : (
        <div className="pms-table-scroll w-full min-w-0">
          <table className="pms-matrix-table min-w-[560px] text-label">
            <thead>
              <tr>
                <th className={HEAD}>Category</th>
                {OCCUPANCIES.map(({ field, label }) => <th key={field} className={HEAD}>{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {plan.categories.map((c) => (
                <tr key={c.roomCategoryId}>
                  <th scope="row" className={`${CELL} text-left font-medium text-ink`}>{c.roomCategoryName}</th>
                  {OCCUPANCIES.map(({ field, label }) => (
                    <td key={field} className={CELL}>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        inputMode="decimal"
                        disabled={!canEdit}
                        aria-label={`${c.roomCategoryName} ${label.toLowerCase()} price`}
                        value={draft[c.roomCategoryId]?.[field] ?? ''}
                        placeholder={field === 'baseAmount' ? '0' : 'Not set'}
                        onChange={(event) => setCell(c.roomCategoryId, field, event.target.value)}
                        className={RATE_INPUT}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!derived ? <p className="pms-helper">Base covers the category's base occupancy. Single is for one adult; extras are per person per night. Seasons move all of them.</p> : null}

      {canEdit ? (
        <div className="flex min-w-0 flex-col gap-3 border-t border-divider pt-3">
          <Checkbox label="Day wise breakup" checked={dayWise} onChange={(event) => setDayWise(event.target.checked)} />
          {dayWise ? (
            <>
              <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 sm:max-w-md">
                <Field label="From">
                  <TextField type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                </Field>
                <Field label="To">
                  <TextField type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
                </Field>
              </div>
              <div className="pms-table-scroll w-full min-w-0">
                <table className="pms-matrix-table min-w-[760px] text-label">
                  <thead>
                    <tr>
                      <th className={HEAD}>Category</th>
                      {WEEK_DAYS.map((day) => <th key={day.iso} className={HEAD}>{day.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {plan.categories.map((c) => (
                      <tr key={c.roomCategoryId}>
                        <th scope="row" className={`${CELL} text-left font-medium text-ink`}>{c.roomCategoryName}</th>
                        {WEEK_DAYS.map((day) => (
                          <td key={day.iso} className={CELL}>
                            <input
                              type="number"
                              min={0}
                              step={50}
                              inputMode="decimal"
                              aria-label={`${c.roomCategoryName} ${day.label} price`}
                              value={dayPrices[`${c.roomCategoryId}|${day.iso}`] ?? ''}
                              placeholder="No change"
                              onChange={(event) => setDayPrices((current) => ({ ...current, [`${c.roomCategoryId}|${day.iso}`]: event.target.value }))}
                              className={RATE_INPUT}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="pms-helper">Each price is set for that weekday on every date in the range. Blank days keep their price.</p>
                <Button variant="primary" type="button" disabled={saving} onClick={() => void applyDayPrices()} icon={<Lucide.CalendarCheck size={14} />} className="w-full sm:w-auto">
                  Apply day prices
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
