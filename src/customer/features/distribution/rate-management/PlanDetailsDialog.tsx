import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, Checkbox, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { ADVANCE_RULES, type AdvanceRule } from '../../../../shared/services/bookingRulesApi';
import type { RatePlan } from './types';

interface Props {
  plan: RatePlan;
  onClose: () => void;
  onSave: (plan: RatePlan) => void;
}

/** Edit of a plan's name, colour and booking terms from the rate editor. */
export function PlanDetailsDialog({ plan, onClose, onSave }: Props) {
  const [name, setName] = useState(plan.name);
  const [color, setColor] = useState(plan.color);
  // A demonstration hotel does not keep these.
  const hasTerms = plan.deskOffer !== undefined;
  const [rule, setRule] = useState<AdvanceRule | ''>(plan.advanceRule ?? '');
  const [percent, setPercent] = useState(String(plan.advancePercent ?? 50));
  const [refundable, setRefundable] = useState(plan.refundable ?? true);
  const [deskOffer, setDeskOffer] = useState(plan.deskOffer ?? false);
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a plan name.');
      return;
    }
    if (rule === 'PERCENT' && !(percent.trim() !== '' && Number(percent) >= 0 && Number(percent) <= 100)) {
      setError('Use a share from 0 to 100.');
      return;
    }
    onSave({ ...plan, name: name.trim(), color, ...(hasTerms ? { advanceRule: rule || null, advancePercent: rule === 'PERCENT' ? Number(percent) : null, refundable, deskOffer } : {}) });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={plan.name}
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="plan-details-form">Submit</Button>
        </>
      )}
    >
      <form id="plan-details-form" onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-body text-ink-secondary">Please enter new rate plan details here</p>
        <label className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3 text-body font-semibold text-ink">
          Name
          <TextField value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3 text-body font-semibold text-ink">
          <label htmlFor="plan-details-color">Color</label>
          <div className="flex items-center gap-4">
            <input id="plan-details-color" type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface p-0.5" />
            <span aria-hidden="true" className="h-6 w-6 rounded shadow-xs" style={{ background: color }} />
          </div>
        </div>
        {hasTerms ? (
          <div className="flex flex-col gap-3 border-t border-divider pt-4">
            <Checkbox checked={deskOffer} onChange={(event) => setDeskOffer(event.target.checked)} label="Offer in a new booking, beside the price of the day" />
            <Checkbox checked={!refundable} onChange={(event) => setRefundable(!event.target.checked)} label="Not refundable: cancelling costs the whole stay" />
            <label className="flex flex-col gap-1.5 text-body font-semibold text-ink">
              Advance asked for
              <SelectField value={rule} onChange={(event) => setRule(event.target.value as AdvanceRule | '')}>
                <option value="">As in the booking rules</option>
                {ADVANCE_RULES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </SelectField>
            </label>
            {rule === 'PERCENT' ? (
              <label className="flex flex-col gap-1.5 text-body font-semibold text-ink">
                Share of the total (%)
                <TextField type="number" min={0} max={100} value={percent} onChange={(event) => setPercent(event.target.value)} />
              </label>
            ) : null}
          </div>
        ) : null}
        {error && <p className="text-label font-medium text-danger-text" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
