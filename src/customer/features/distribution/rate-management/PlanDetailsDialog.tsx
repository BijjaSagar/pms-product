import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, TextField } from '../../../../shared/components/ui/primitives';
import type { RatePlan } from '../../../../shared/services/rateApi';

interface Props {
  plan: RatePlan;
  onClose: () => void;
  onSave: (changes: { name: string; color: string }) => Promise<void>;
}

/** Quick edit of a plan's name and colour from the rate editor. */
export function PlanDetailsDialog({ plan, onClose, onSave }: Props) {
  const [name, setName] = useState(plan.name);
  const [color, setColor] = useState(plan.color);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter a plan name.');
      return;
    }
    setSaving(true);
    await onSave({ name: name.trim(), color });
    setSaving(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={plan.name}
      subtitle={`Code ${plan.code}`}
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" form="plan-details-form" disabled={saving}>Save</Button>
        </>
      )}
    >
      <form id="plan-details-form" onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <label className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3 text-body font-semibold text-ink">
          Name
          <TextField value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3 text-body font-semibold text-ink">
          <label htmlFor="plan-details-color">Colour</label>
          <div className="flex items-center gap-4">
            <input id="plan-details-color" type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface p-0.5" />
            <span aria-hidden="true" className="h-6 w-6 rounded shadow-xs" style={{ background: color }} />
          </div>
        </div>
        {error && <p className="text-label font-medium text-danger-text" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
