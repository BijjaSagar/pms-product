import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Field, Switch } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { displayError } from '../../../../shared/services/errors';
import type { MealPlanDetails } from '../../../../shared/services/mealPlanApi';
import { rateApi } from '../../../../shared/services/rateApi';
import type { PlanCategoryInput, RatePlan, RatePlanKind } from '../../../../shared/services/rateApi';
import { toast } from '../../../../shared/utils/toast';
import { DEFAULT_PLAN_COLOR, PLAN_KIND_LABEL, parseAmount } from './data';

interface Props {
  propertyId: string;
  plan: RatePlan | null;
  initialKind: RatePlanKind;
  plans: RatePlan[];
  categories: Array<{ id: string; name: string }>;
  mealPlans: MealPlanDetails[];
  onClose: () => void;
  onSaved: () => void;
}

/** The four prices of a category as typed; blank optional prices are left unset. */
interface PriceDraft {
  base: string;
  single: string;
  extraAdult: string;
  extraChild: string;
}

const KIND_HINT: Record<RatePlanKind, string> = {
  BAR: 'The base price of each room category. A property has one active best available rate.',
  PACKAGE: 'A room sold with meals or services, at its own prices.',
  DERIVED: 'Follows another plan, moved by a percentage: for example non-refundable at -10%.',
};

const text = (amount: string | null) => (amount === null ? '' : String(Number(amount)));

/** Creates a rate plan or changes one. The code and the type are fixed once a plan exists, as bookings name it by code. */
export function RatePlanDialog({ propertyId, plan, initialKind, plans, categories, mealPlans, onClose, onSaved }: Props) {
  const [kind, setKind] = useState<RatePlanKind>(plan?.kind ?? initialKind);
  const [code, setCode] = useState(plan?.code ?? '');
  const [name, setName] = useState(plan?.name ?? '');
  const [color, setColor] = useState(plan?.color ?? DEFAULT_PLAN_COLOR);
  const [description, setDescription] = useState(plan?.description ?? '');
  const [mealPlanCode, setMealPlanCode] = useState(plan?.mealPlanCode ?? mealPlans[0]?.code ?? '');
  const parents = plans.filter((candidate) => candidate.id !== plan?.id);
  const [derivedFromId, setDerivedFromId] = useState(plan?.derivedFromId ?? parents.find((p) => p.kind === 'BAR')?.id ?? parents[0]?.id ?? '');
  const [adjustment, setAdjustment] = useState(String(plan?.adjustmentPct ?? -10));
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [prices, setPrices] = useState<Record<string, PriceDraft>>(() =>
    Object.fromEntries(
      (plan?.categories ?? []).map((c) => [
        c.roomCategoryId,
        { base: text(c.baseAmount), single: text(c.singleAmount), extraAdult: text(c.extraAdultAmount), extraChild: text(c.extraChildAmount) },
      ]),
    ),
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const derived = kind === 'DERIVED';
  const parent = plans.find((candidate) => candidate.id === derivedFromId);
  // A derived plan can only sell what the plan it follows sells.
  const offered = derived ? categories.filter((c) => parent?.categories.some((pc) => pc.roomCategoryId === c.id)) : categories;
  const chosen = offered.filter((c) => prices[c.id]);

  const toggleCategory = (id: string, on: boolean) =>
    setPrices((current) => {
      const next = { ...current };
      if (on) next[id] = { base: '', single: '', extraAdult: '', extraChild: '' };
      else delete next[id];
      return next;
    });
  const setPrice = (id: string, field: keyof PriceDraft, value: string) => setPrices((current) => ({ ...current, [id]: { ...current[id]!, [field]: value } }));

  const save = async () => {
    if (name.trim().length < 2) return setError('Enter a plan name.');
    if (!plan && !/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(code.trim())) return setError('The code is 2 to 20 letters, digits, - or _.');
    if (!mealPlanCode) return setError('Choose a meal plan.');
    if (chosen.length === 0) return setError('Choose at least one room category.');
    const pct = Number(adjustment);
    if (derived && (!derivedFromId || !Number.isFinite(pct) || pct < -90 || pct > 500)) return setError('Choose the plan to follow and an adjustment between -90% and 500%.');
    const rows: PlanCategoryInput[] = [];
    for (const category of chosen) {
      const draft = prices[category.id]!;
      if (derived) {
        rows.push({ roomCategoryId: category.id });
        continue;
      }
      const baseAmount = parseAmount(draft.base);
      if (baseAmount === null) return setError(`Enter a base price for ${category.name}.`);
      rows.push({
        roomCategoryId: category.id,
        baseAmount,
        singleAmount: parseAmount(draft.single),
        extraAdultAmount: parseAmount(draft.extraAdult),
        extraChildAmount: parseAmount(draft.extraChild),
      });
    }
    setError('');
    setSaving(true);
    const body = {
      name: name.trim(),
      color,
      description: description.trim(),
      mealPlanCode,
      isActive,
      categories: rows,
      ...(derived ? { derivedFromId, adjustmentPct: pct } : {}),
    };
    try {
      if (plan) await rateApi.updatePlan(propertyId, plan.id, body);
      else await rateApi.createPlan(propertyId, { ...body, code: code.trim(), kind });
      toast(plan ? 'Rate plan saved' : 'Rate plan created', { detail: body.name, tone: 'success' });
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
      title={plan ? `Edit ${plan.name}` : 'Create rate plan'}
      subtitle={KIND_HINT[kind]}
      wide
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="button" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}>
            {plan ? 'Save plan' : 'Create plan'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
          <Field label="Plan name" required>
            <TextField autoFocus value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="e.g. Best Available Rate" />
          </Field>
          <Field label="Code" required hint={plan ? 'Bookings use this code, so it stays as created.' : 'Bookings name the plan by this code.'}>
            <TextField value={code} disabled={!!plan} maxLength={20} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="BAR" className="font-mono uppercase" />
          </Field>
          <Field label="Type" required>
            <SelectField value={kind} disabled={!!plan} onChange={(event) => setKind(event.target.value as RatePlanKind)}>
              {(['BAR', 'PACKAGE', 'DERIVED'] as const).map((value) => (
                <option key={value} value={value}>{PLAN_KIND_LABEL[value]}</option>
              ))}
            </SelectField>
          </Field>
          <Field label="Meal plan" required>
            <SelectField value={mealPlanCode} onChange={(event) => setMealPlanCode(event.target.value)}>
              {mealPlans.map((meal) => (
                <option key={meal.code} value={meal.code}>{meal.displayName} ({meal.code})</option>
              ))}
            </SelectField>
          </Field>
          {derived ? (
            <>
              <Field label="Follows" required>
                <SelectField
                  value={derivedFromId}
                  onChange={(event) => {
                    setDerivedFromId(event.target.value);
                    setPrices({});
                  }}
                >
                  {parents.length === 0 ? <option value="">Create a plan to follow first</option> : null}
                  {parents.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>{candidate.name} ({candidate.code})</option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Adjustment (%)" required hint="Negative for a discount, positive for a supplement.">
                <TextField type="number" inputMode="decimal" min={-90} max={500} step={0.5} value={adjustment} onChange={(event) => setAdjustment(event.target.value)} />
              </Field>
            </>
          ) : null}
          <Field label="Description" className="sm:col-span-2">
            <TextArea value={description} maxLength={500} rows={2} onChange={(event) => setDescription(event.target.value)} placeholder="What this plan includes" className="resize-y" />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <label className="flex items-center gap-3 text-label font-semibold text-ink-secondary">
              Colour
              <input type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface p-0.5" />
            </label>
            <span className="flex items-center gap-2 text-label font-semibold text-ink-secondary">
              Selling
              <Switch label="Plan is selling" checked={isActive} onChange={setIsActive} />
            </span>
          </div>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="pms-label mb-2">
            Room categories {derived ? '' : 'and base prices'}
          </legend>
          {offered.length === 0 ? (
            <p className="text-label text-ink-muted">{derived ? 'The plan to follow sells no room category yet.' : 'This property has no room categories yet. Add them in Settings › Room Setup.'}</p>
          ) : null}
          {offered.map((category) => {
            const draft = prices[category.id];
            return (
              <div key={category.id} className={`rounded-xl border p-3 ${draft ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
                <Checkbox label={category.name} checked={!!draft} onChange={(event) => toggleCategory(category.id, event.target.checked)} />
                {draft && !derived ? (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                    {([
                      ['base', 'Base price', true],
                      ['single', 'Single', false],
                      ['extraAdult', 'Extra adult', false],
                      ['extraChild', 'Extra child', false],
                    ] as const).map(([field, label, required]) => (
                      <Field key={field} label={label} required={required}>
                        <TextField
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step={50}
                          value={draft[field]}
                          placeholder={required ? '0' : 'Not set'}
                          onChange={(event) => setPrice(category.id, field, event.target.value)}
                          aria-label={`${category.name} ${label.toLowerCase()}`}
                        />
                      </Field>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
          {!derived ? <p className="pms-helper">The base price covers the category's base occupancy. Single applies to one adult; extras are per person per night.</p> : null}
        </fieldset>
        {error ? <p className="text-label font-medium text-danger-text" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
