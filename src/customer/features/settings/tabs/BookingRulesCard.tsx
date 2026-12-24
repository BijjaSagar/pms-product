import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { ADVANCE_RULES, CHECK_IN_PAYMENTS, bookingRulesApi, type BookingRules } from '../../../../shared/services/bookingRulesApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

type NumberKey = 'freeCancelDays' | 'lateCancelPercent' | 'noShowPercent' | 'priceFloorPercent' | 'holdHours' | 'quoteDays' | 'advancePercent' | 'roomChargeLimit' | 'idPhotoDays';
const FIELDS: Array<{ key: NumberKey | 'freeCancelTime' | 'noShowFrom' | 'holdLatestTime' | 'releaseTime'; label: string; hint: string; max?: number; min?: number; whole?: boolean; optional?: boolean }> = [
  { key: 'freeCancelDays', label: 'Free cancellation until (days before arrival)', hint: 'Used when no rule below is set', max: 365, whole: true },
  { key: 'freeCancelTime', label: 'Free cancellation until (time)', hint: 'On that day, hotel time' },
  { key: 'lateCancelPercent', label: 'Late cancellation (%)', hint: 'Share of the first night, 0 to 100', max: 100 },
  { key: 'noShowPercent', label: 'No-show (%)', hint: 'Share of the first night, 0 to 100', max: 100 },
  { key: 'noShowFrom', label: 'No-show from', hint: 'Time on the arrival day' },
  { key: 'priceFloorPercent', label: 'Lowest price without a manager (% under the rate)', hint: 'A lower price needs a manager and a reason', max: 100 },
  { key: 'holdHours', label: 'A hold lasts (hours)', hint: 'Then the room is free again by itself', min: 1, max: 720, whole: true },
  { key: 'holdLatestTime', label: 'A hold ends at the latest at', hint: 'On the evening before arrival' },
  { key: 'releaseTime', label: 'Let go without a guarantee at', hint: 'On the arrival day, if the guest has not come' },
  { key: 'quoteDays', label: 'A quote is good for (days)', hint: 'A quote keeps no room', min: 1, max: 90, whole: true },
  { key: 'advancePercent', label: 'Share asked in advance (%)', hint: 'Used when the advance is a share of the total', max: 100 },
  { key: 'roomChargeLimit', label: 'Charges to the room up to (₹)', hint: 'Restaurant and other bills. Empty means no limit', max: 9_999_999, optional: true },
  { key: 'idPhotoDays', label: 'Remove ID photos after (days)', hint: 'Counted from check-out. Empty keeps them. Ask your legal adviser how long they are needed', min: 1, max: 3650, whole: true, optional: true },
];

/** What a late cancellation, a no-show and a low price cost or need at this hotel. */
export function BookingRulesCard({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const resource = useApiResource(() => bookingRulesApi.get(propertyId), [propertyId]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const rules = resource.data;
  if (!rules) return resource.error ? <Card><p role="alert" className="text-label text-danger-text">{resource.error}</p></Card> : null;

  const valueOf = (key: string) => draft[key] ?? String(rules[key as keyof BookingRules] ?? '');
  const errorOf = ({ key, max, min = 0, whole, optional }: (typeof FIELDS)[number]) => {
    const value = valueOf(key);
    if (max === undefined) return value ? undefined : 'Choose a time.';
    if (optional && value.trim() === '') return undefined;
    const number = Number(value);
    return value.trim() !== '' && number >= min && number <= max && (!whole || Number.isInteger(number)) ? undefined : `Use a ${whole ? 'whole ' : ''}number from ${min} to ${max}.`;
  };
  const wrong = FIELDS.some((field) => errorOf(field));

  const save = async () => {
    setSaving(true);
    try {
      await bookingRulesApi.save(propertyId, {
        ...Object.fromEntries(FIELDS.map(({ key, max }) => [key, max === undefined ? valueOf(key) : valueOf(key).trim() === '' ? null : Number(valueOf(key))])),
        checkInPayment: valueOf('checkInPayment'),
        wifiCode: valueOf('wifiCode').trim() || null,
        advanceRule: valueOf('advanceRule'),
      } as unknown as BookingRules);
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
      <CardTitle icon={Lucide.ShieldCheck} title="Booking rules" subtitle="Cancelling and not arriving, holds and quotes, payment, check-in, and how low a price may go" />
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Advance for a guaranteed booking" hint="A rate plan can ask for something else">
          <SelectField disabled={!canEdit} value={valueOf('advanceRule')} onChange={(e) => setDraft({ ...draft, advanceRule: e.target.value })}>
            {ADVANCE_RULES.map((rule) => <option key={rule.value} value={rule.value}>{rule.label}</option>)}
          </SelectField>
        </Field>
        <Field label="Paid before the key is given" hint="A manager can go past this with a reason">
          <SelectField disabled={!canEdit} value={valueOf('checkInPayment')} onChange={(e) => setDraft({ ...draft, checkInPayment: e.target.value })}>
            {CHECK_IN_PAYMENTS.map((rule) => <option key={rule.value} value={rule.value}>{rule.label}</option>)}
          </SelectField>
        </Field>
        <Field label="Wi-Fi code for guests" hint="Shown to the desk at check-in">
          <TextField maxLength={60} disabled={!canEdit} value={valueOf('wifiCode')} onChange={(e) => setDraft({ ...draft, wifiCode: e.target.value })} />
        </Field>
        {FIELDS.map((field) => ({ ...field, error: errorOf(field) })).map(({ key, label, hint, min = 0, max, error }) => (
          <Field key={key} label={label} hint={hint} error={error}>
            <TextField
              type={max === undefined ? 'time' : 'number'} min={max === undefined ? undefined : min} max={max} disabled={!canEdit}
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
