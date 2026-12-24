import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { bookingRulesApi, type BookingRules } from '../../../../shared/services/bookingRulesApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

type NumberKey = 'freeCancelDays' | 'lateCancelPercent' | 'noShowPercent' | 'priceFloorPercent';
const FIELDS: Array<{ key: NumberKey | 'freeCancelTime' | 'noShowFrom'; label: string; hint: string; max?: number }> = [
  { key: 'freeCancelDays', label: 'Free cancellation until (days before arrival)', hint: 'Used when no rule below is set', max: 365 },
  { key: 'freeCancelTime', label: 'Free cancellation until (time)', hint: 'On that day, hotel time' },
  { key: 'lateCancelPercent', label: 'Late cancellation (%)', hint: 'Share of the first night, 0 to 100', max: 100 },
  { key: 'noShowPercent', label: 'No-show (%)', hint: 'Share of the first night, 0 to 100', max: 100 },
  { key: 'noShowFrom', label: 'No-show from', hint: 'Time on the arrival day' },
  { key: 'priceFloorPercent', label: 'Lowest price without a manager (% under the rate)', hint: 'A lower price needs a manager and a reason', max: 100 },
];

/** What a late cancellation, a no-show and a low price cost or need at this hotel. */
export function BookingRulesCard({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const resource = useApiResource(() => bookingRulesApi.get(propertyId), [propertyId]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const rules = resource.data;
  if (!rules) return resource.error ? <Card><p role="alert" className="text-label text-danger-text">{resource.error}</p></Card> : null;

  const valueOf = (key: string) => draft[key] ?? String(rules[key as keyof BookingRules]);
  const errorOf = (key: string, max?: number) => {
    const value = valueOf(key);
    if (max === undefined) return value ? undefined : 'Choose a time.';
    const number = Number(value);
    const whole = key !== 'freeCancelDays' || Number.isInteger(number);
    return value.trim() !== '' && number >= 0 && number <= max && whole ? undefined : `Use a ${key === 'freeCancelDays' ? 'whole ' : ''}number from 0 to ${max}.`;
  };
  const wrong = FIELDS.some((field) => errorOf(field.key, field.max));

  const save = async () => {
    setSaving(true);
    try {
      await bookingRulesApi.save(propertyId, Object.fromEntries(FIELDS.map(({ key, max }) => [key, max === undefined ? valueOf(key) : Number(valueOf(key))])) as unknown as BookingRules);
      setDraft({});
      resource.refresh();
      toast('Booking rules saved', { tone: 'success' });
    } catch (error) {
      toast('Could not save the booking rules', { detail: displayError(error), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle icon={Lucide.ShieldCheck} title="Booking rules" subtitle="What a late cancellation or a no-show costs, and how low a price may go" />
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {FIELDS.map(({ key, label, hint, max }) => (
          <Field key={key} label={label} hint={hint} error={errorOf(key, max)}>
            <TextField
              type={max === undefined ? 'time' : 'number'} min={max === undefined ? undefined : 0} max={max} disabled={!canEdit}
              value={valueOf(key)} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      {canEdit ? (
        <div className="mt-4 flex justify-end">
          <Button variant="primary" onClick={() => void save()} disabled={saving || wrong || Object.keys(draft).length === 0} icon={<Lucide.Save size={14} />}>
            {saving ? 'Saving…' : 'Save rules'}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
