import { useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../../../shared/components/ui/controls';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, NumberInput, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { ADVANCE_RULES, type AdvanceRule } from '../../../../shared/services/bookingRulesApi';
import type { RatePlanInput } from '../../../../shared/services/rateManagementApi';
import { ColourField } from './ColourField';
import { PLAN_COLORS } from './data';
import { FormSection, SettingRow } from './FormParts';
import type { RatePlan } from './types';

interface Props {
  /** The plan to change; null adds one. */
  plan: RatePlan | null;
  plans: RatePlan[];
  onClose: () => void;
  onSubmit: (input: RatePlanInput) => Promise<void>;
}

/** A ready colour no plan has yet, so the plans can be told apart on the planner. */
const freeColor = (plans: RatePlan[]): string =>
  (PLAN_COLORS.find(({ value }) => !plans.some((plan) => plan.color.toLowerCase() === value)) ?? PLAN_COLORS[0]!).value;

/** Adds a rate plan or changes one: its name, colour and booking terms, and for a new one the prices it starts from. */
export function RatePlanDialog({ plan, plans, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<RatePlanInput>(() => ({
    name: plan?.name ?? '',
    color: plan?.color ?? freeColor(plans),
    copyFromId: (plans.find((item) => item.isDefault) ?? plans[0])?.id ?? '',
    changePct: 0,
    advanceRule: plan?.advanceRule ?? null,
    advancePercent: plan?.advancePercent ?? 50,
    refundable: plan?.refundable ?? true,
    deskOffer: plan?.deskOffer ?? false,
  }));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const name = form.name.trim();
  const nameProblem = !name ? 'Enter a name'
    : plans.some((item) => item.id !== plan?.id && item.name.trim().toLowerCase() === name.toLowerCase()) ? 'Another plan has this name' : undefined;
  const set = (changes: Partial<RatePlanInput>) => setForm((previous) => ({ ...previous, ...changes }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (nameProblem) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit({ ...form, name, advancePercent: form.advanceRule === 'PERCENT' ? form.advancePercent : null });
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not save the rate plan.');
      setSaving(false);
    }
  };

  return (
    <Modal
      open wide onClose={onClose} title={plan ? 'Edit plan' : 'New plan'}
      footer={
        <>
          {error ? <p role="alert" className="min-w-0 basis-full self-center text-label font-medium text-danger-text sm:flex-1 sm:basis-0">{error}</p> : null}
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" form="rate-plan-form" disabled={saving}>{saving ? 'Saving…' : plan ? 'Save changes' : 'Create plan'}</Button>
        </>
      }
    >
      <form id="rate-plan-form" noValidate onSubmit={(event) => { void submit(event); }} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Plan name" required error={tried ? nameProblem : undefined}>
            <TextField value={form.name} maxLength={100} autoFocus placeholder="For example Long stay" onChange={(event) => set({ name: event.target.value })} />
          </Field>
          <ColourField value={form.color} onChange={(color) => set({ color })} />
        </div>

        {plan ? null : (
          <FormSection title="Prices">
            <div className="grid gap-3 border-t border-hairline pt-3 sm:grid-cols-2">
              <Field label="Copy prices from">
                <SelectField value={form.copyFromId} onChange={(event) => set({ copyFromId: event.target.value })}>
                  {plans.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </SelectField>
              </Field>
              <Field label="Raise or lower them by (%)" hint={form.changePct === 0 ? '0 keeps them the same, −10 makes them 10% lower' : `${Math.abs(form.changePct)}% ${form.changePct > 0 ? 'higher' : 'lower'}, rounded to the nearest 50`}>
                <NumberInput whole min={-90} max={500} value={form.changePct} onChange={(changePct) => set({ changePct })} />
              </Field>
            </div>
          </FormSection>
        )}

        <FormSection title="Booking terms">
          <ul>
            <SettingRow title="Offer in New booking" text="Staff can choose it beside the price of the day" on={form.deskOffer} onChange={(deskOffer) => set({ deskOffer })} />
            <SettingRow title="Refundable" text={form.refundable ? "Cancelling follows the hotel's rules" : 'Cancelling costs the whole stay'} on={form.refundable} onChange={(refundable) => set({ refundable })} />
          </ul>
          <div className="grid gap-3 border-t border-hairline pt-3 sm:grid-cols-2">
            <Field label="Advance payment">
              <SelectField value={form.advanceRule ?? ''} onChange={(event) => set({ advanceRule: (event.target.value || null) as AdvanceRule | null })}>
                <option value="">As in the booking rules</option>
                {ADVANCE_RULES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </SelectField>
            </Field>
            {form.advanceRule === 'PERCENT' ? (
              <Field label="Share of the total (%)">
                <NumberInput min={0} max={100} value={form.advancePercent} onChange={(advancePercent) => set({ advancePercent })} />
              </Field>
            ) : null}
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
