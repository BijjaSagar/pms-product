import type { ReactNode } from 'react';
import { BrandStepper } from '../../../components/brand/BrandControls';
import { LocationFields } from '../../../components/brand/LocationFields';
import { FIELD, FIELD_INVALID } from '../../../components/brand/brandStyles';
import { MAX_FLOORS } from '../../../utils/floorPlan';
import { MAX_CODE_LENGTH, MAX_ROOMS } from './draft';
import type { PropertyDraft, PropertyErrors } from './draft';
import { CURRENCIES, currencyOfCountry } from '../../../utils/locations';
import { Card, CardTitle } from '../../../components/ui/display';
import { Field } from '../../../components/ui/controls';
import { SelectField, TextField } from '../../../components/ui/primitives';

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <Card>
      <CardTitle title={title} subtitle={subtitle} />
      {children}
    </Card>
  );
}

interface PropertyStepProps {
  value: PropertyDraft;
  onChange: (patch: Partial<PropertyDraft>) => void;
  /** Only passed once the user has tried to continue, so untouched fields do not shout. */
  errors: PropertyErrors;
}

/** Step 1: who and where the property is, its currency, and how many floors and rooms it has. */
export function PropertyStep({ value, onChange, errors }: PropertyStepProps) {
  const text = (error?: string) => (error ? FIELD_INVALID : FIELD);
  return (
    <div className="flex flex-col gap-2">
      <Section title="Basic details" subtitle="How guests and your team will recognise the property">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
          <Field label="Property name" required error={errors.name}>
            <TextField
              className={text(errors.name)}
              value={value.name}
              maxLength={150}
              autoFocus
              placeholder="e.g. Seaside Grand Hotel"
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </Field>
          <Field label="Abbreviation" required hint={`Up to ${MAX_CODE_LENGTH} letters`} error={errors.code}>
            <TextField
              className={`${text(errors.code)} font-medium uppercase tracking-wide`}
              value={value.code}
              maxLength={MAX_CODE_LENGTH}
              placeholder="SGH"
              onChange={(e) => onChange({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
            />
          </Field>
        </div>
      </Section>

      <Section title="Location" subtitle="Where the property is situated">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <LocationFields
            field={Field}
            required
            inputClassName={FIELD}
            value={value}
            errors={errors}
            // The currency follows the country; it can still be changed below.
            onChange={(patch) => onChange(patch.country === undefined ? patch : { ...patch, currency: currencyOfCountry(patch.country) })}
          />
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Section title="Billing" subtitle="Currency used for rates and invoices">
          <Field label="Currency" required error={errors.currency}>
            <SelectField value={value.currency} onChange={(e) => onChange({ currency: e.target.value })}>
              <option value="">Select currency</option>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </SelectField>
          </Field>
        </Section>

        <Section title="Capacity" subtitle="You'll place each room on its floor in step 3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="No. of floors">
              <BrandStepper label="No. of floors" value={value.floors} min={1} max={MAX_FLOORS} onChange={(floors) => onChange({ floors })} />
            </Field>
            <Field label="No. of rooms">
              <BrandStepper label="No. of rooms" value={value.rooms} min={1} max={MAX_ROOMS} onChange={(rooms) => onChange({ rooms })} />
            </Field>
          </div>
        </Section>
      </div>
    </div>
  );
}
