import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { propertyApi, type PropertyDetails, type PropertyUpdate } from '../../../../shared/services/propertyApi';
import { propertyLogoApi } from '../../../../shared/services/propertyLogoApi';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { Badge, Card } from '../../../../shared/components/ui/display';
import { PropertyLogoCard } from '../components/PropertyLogoCard';
import { FormSection, ReadOnlyNotice, ToggleRow } from '../components/SettingsKit';
import { UnsavedBar } from '../../../../shared/components/layout/SettingsLayout';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';

interface PropertyForm {
  name: string;
  code: string;
  propertyGroup: string;
  googleAnalyticsTag: string;
  metaPixel: string;
  addressLine1: string;
  addressLine2: string;
  postalCode: string;
  country: string;
  state: string;
  city: string;
  primaryPhone: string;
  secondaryPhone: string;
  website: string;
  defaultCurrency: string;
  checkoutToleranceValue: string;
  locationMapUrl: string;
  latitude: string;
  longitude: string;
  propertySegment: string;
  propertyType: string;
  taxType: string;
  gstn: string;
  tripAdvisorListingName: string;
  tripAdvisorPropertyId: string;
  googleListingName: string;
  trivagoListingName: string;
  corporateAddress: string;
  ignoreDecimalInBillSettlement: boolean;
  autoConfirmBookings: boolean;
}

type StringKey = { [K in keyof PropertyForm]: PropertyForm[K] extends string ? K : never }[keyof PropertyForm];
type BooleanKey = { [K in keyof PropertyForm]: PropertyForm[K] extends boolean ? K : never }[keyof PropertyForm];

interface Option {
  value: string;
  label: string;
}

const CURRENCY_OPTIONS: Option[] = [
  { value: 'INR', label: 'INR - Indian Rupee (₹)' },
  { value: 'USD', label: 'USD - US dollar ($)' },
  { value: 'EUR', label: 'EUR - euro (€)' },
  { value: 'GBP', label: 'GBP - british pound (£)' },
  { value: 'AED', label: 'AED - UAE dirham' },
];

const SEGMENT_OPTIONS: Option[] = ['Budget', 'Economy', 'Midscale', 'Upscale', 'Luxury', 'Resort'].map((v) => ({
  value: v,
  label: v,
}));

const TAX_TYPE_OPTIONS: Option[] = ['GST', 'VAT', 'Service Tax', 'None'].map((v) => ({ value: v, label: v }));

const PROPERTY_TYPE_OPTIONS: Option[] = ['Hotel', 'Resort', 'Boutique Hotel', 'Serviced Apartment', 'Villa', 'Homestay', 'Guest House', 'Hostel'].map(
  (v) => ({ value: v, label: v }),
);

const toForm = (p: PropertyDetails): PropertyForm => ({
  name: p.name,
  code: p.code,
  propertyGroup: p.propertyGroup ?? '',
  googleAnalyticsTag: p.googleAnalyticsTag ?? '',
  metaPixel: p.metaPixel ?? '',
  addressLine1: p.addressLine1 ?? '',
  addressLine2: p.addressLine2 ?? '',
  postalCode: p.postalCode ?? '',
  country: p.country,
  state: p.state ?? '',
  city: p.city,
  primaryPhone: p.primaryPhone ?? '',
  secondaryPhone: p.secondaryPhone ?? '',
  website: p.website ?? '',
  defaultCurrency: p.defaultCurrency,
  checkoutToleranceValue: p.checkoutToleranceValue?.toString() ?? '',
  locationMapUrl: p.locationMapUrl ?? '',
  latitude: p.latitude?.toString() ?? '',
  longitude: p.longitude?.toString() ?? '',
  propertySegment: p.propertySegment ?? '',
  propertyType: p.propertyType ?? '',
  taxType: p.taxType ?? '',
  gstn: p.gstn ?? '',
  tripAdvisorListingName: p.tripAdvisorListingName ?? '',
  tripAdvisorPropertyId: p.tripAdvisorPropertyId ?? '',
  googleListingName: p.googleListingName ?? '',
  trivagoListingName: p.trivagoListingName ?? '',
  corporateAddress: p.corporateAddress ?? '',
  ignoreDecimalInBillSettlement: p.ignoreDecimalInBillSettlement,
  autoConfirmBookings: p.autoConfirmBookings,
});

/** Blank optional fields are sent as null so they are cleared on the data layer. */
const optional = (value: string) => (value.trim() === '' ? null : value.trim());

/** Blank -> null; otherwise the number, or NaN when it is not one. */
const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value));

export function PropertyDetailsTab({
  property,
  canEdit,
  onSaved,
}: {
  property: PropertyDetails;
  canEdit: boolean;
  /** Called after a successful save so the header and other screens refresh. */
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<PropertyForm>(() => toForm(property));
  // What the data layer holds; the form is "dirty" while it differs from this.
  const [baseline, setBaseline] = useState<PropertyForm>(() => toForm(property));
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  const setText = (key: StringKey, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const setFlag = (key: BooleanKey, value: boolean) => setForm((prev) => ({ ...prev, [key]: value }));

  const text = (
    key: StringKey,
    label: string,
    opts: { required?: boolean; wide?: boolean; type?: string; placeholder?: string; upper?: boolean; hint?: string } = {},
  ) => (
    <Field label={label} required={opts.required} hint={opts.hint} className={opts.wide ? 'sm:col-span-2' : ''}>
      <TextField
        type={opts.type ?? 'text'}
        value={form[key]}
        placeholder={opts.placeholder}
        onChange={(e) => setText(key, opts.upper ? e.target.value.toUpperCase() : e.target.value)}
        className={opts.upper ? 'uppercase' : ''}
      />
    </Field>
  );

  const select = (key: StringKey, label: string, options: Option[], opts: { required?: boolean; empty?: string } = {}) => {
    const current = form[key];
    // A stored value outside the list still shows up as the selection.
    const all = current && !options.some((o) => o.value === current) ? [{ value: current, label: current }, ...options] : options;
    return (
      <Field label={label} required={opts.required}>
        <SelectField value={current} onChange={(e) => setText(key, e.target.value)}>
          {opts.empty ? <option value="">{opts.empty}</option> : null}
          {all.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
      </Field>
    );
  };

  const flag = (key: BooleanKey, label: string, description: string) => (
    <ToggleRow
      label={label}
      description={description}
      checked={form[key]}
      onChange={(checked) => setFlag(key, checked)}
      className="sm:col-span-2"
    />
  );

  const handleSave = async () => {
    const required: [string, string][] = [
      [form.name, 'Name'],
      [form.code, 'Abbreviation'],
      [form.city, 'City'],
      [form.country, 'Country'],
      [form.defaultCurrency, 'Currency'],
    ];
    const missing = required.find(([value]) => value.trim() === '');
    if (missing) {
      toast(`${missing[1]} is required`, { tone: 'warning' });
      return;
    }
    const tolerance = optionalNumber(form.checkoutToleranceValue);
    if (tolerance !== null && (!Number.isInteger(tolerance) || tolerance < 0)) {
      toast('Check the checkout tolerance', { detail: 'Use a whole number of minutes, 0 or more.', tone: 'warning' });
      return;
    }
    if (form.website.trim() !== '' && !/^https?:\/\/\S+$/i.test(form.website.trim())) {
      toast('Check the website', { detail: 'Start it with http:// or https://.', tone: 'warning' });
      return;
    }
    const latitude = optionalNumber(form.latitude);
    if (latitude !== null && !(latitude >= -90 && latitude <= 90)) {
      toast('Check the latitude', { detail: 'Use a number between -90 and 90.', tone: 'warning' });
      return;
    }
    const longitude = optionalNumber(form.longitude);
    if (longitude !== null && !(longitude >= -180 && longitude <= 180)) {
      toast('Check the longitude', { detail: 'Use a number between -180 and 180.', tone: 'warning' });
      return;
    }
    if (form.gstn.trim() !== '' && !/^[0-9A-Za-z]{15}$/.test(form.gstn.trim())) {
      toast('Check the GSTN', { detail: 'It has 15 letters or digits.', tone: 'warning' });
      return;
    }

    const body: PropertyUpdate = {
      name: form.name.trim(),
      code: form.code.trim(),
      propertyGroup: optional(form.propertyGroup),
      googleAnalyticsTag: optional(form.googleAnalyticsTag),
      metaPixel: optional(form.metaPixel),
      addressLine1: optional(form.addressLine1),
      addressLine2: optional(form.addressLine2),
      postalCode: optional(form.postalCode),
      country: form.country.trim(),
      state: optional(form.state),
      city: form.city.trim(),
      primaryPhone: optional(form.primaryPhone),
      secondaryPhone: optional(form.secondaryPhone),
      website: optional(form.website),
      defaultCurrency: form.defaultCurrency,
      ignoreDecimalInBillSettlement: form.ignoreDecimalInBillSettlement,
      checkoutToleranceValue: tolerance,
      locationMapUrl: optional(form.locationMapUrl),
      latitude,
      longitude,
      propertySegment: optional(form.propertySegment),
      propertyType: optional(form.propertyType),
      taxType: optional(form.taxType),
      gstn: optional(form.gstn),
      tripAdvisorListingName: optional(form.tripAdvisorListingName),
      tripAdvisorPropertyId: optional(form.tripAdvisorPropertyId),
      googleListingName: optional(form.googleListingName),
      trivagoListingName: optional(form.trivagoListingName),
      corporateAddress: optional(form.corporateAddress),
      autoConfirmBookings: form.autoConfirmBookings,
    };

    setSaving(true);
    try {
      const saved = await propertyApi.update(property.id, body);
      // Show what the data layer stored (it upper-cases the code and GSTN).
      const next = toForm(saved);
      setForm(next);
      setBaseline(next);
      await onSaved();
      toast('Settings saved successfully', { tone: 'success' });
    } catch (err) {
      toast('Could not save settings', { detail: displayError(err), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    // A disabled fieldset disables every input, select and checkbox inside it.
    <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
      <div className="pms-page">
        <PageHeader title="Property details" subtitle="Identity, address, billing and listing details" />
        {!canEdit ? <ReadOnlyNotice what="property details" /> : null}

        {/* Who this property is, as the form currently reads. */}
        <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Lucide.Building2 size={20} className="flex-none text-ink-secondary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-disp2 font-semibold leading-tight text-ink">{form.name.trim() || 'Unnamed property'}</p>
              <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-label text-ink-secondary">
                {form.code.trim() ? <Badge tone="neutral">{form.code.trim()}</Badge> : null}
                <span className="min-w-0 truncate">{[form.city.trim(), form.country.trim()].filter(Boolean).join(', ') || 'No location yet'}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-none flex-wrap items-center gap-2">
            {form.propertyType ? <Badge tone="warning">{form.propertyType}</Badge> : null}
            {form.propertySegment ? <Badge tone="info">{form.propertySegment}</Badge> : null}
            <Badge tone="neutral">{form.defaultCurrency}</Badge>
          </div>
        </Card>

        {/* Two balanced columns from 1280px; a single column below */}
        <div className="pms-fill grid grid-cols-1 gap-3 xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3">
            <PropertyLogoCard propertyId={property.id} initial={propertyLogoApi.status(property)} canEdit={canEdit} />

            <FormSection title="Basic information" subtitle="Core details about your property">
              {text('name', 'Name', { required: true, wide: true })}
              {text('propertyGroup', 'Property group')}
              {text('code', 'Abbreviation', { required: true, upper: true, hint: 'New booking, bill and petty cash numbers are this and five digits, without signs or spaces' })}
              {select('propertySegment', 'Property segment', SEGMENT_OPTIONS, { empty: 'Select segment' })}
              {select('propertyType', 'Property type', PROPERTY_TYPE_OPTIONS, { empty: 'Select type' })}
            </FormSection>

            <FormSection title="Address & location" subtitle="Where guests find you">
              {text('addressLine1', 'Address line 1', { wide: true })}
              {text('addressLine2', 'Address line 2', { wide: true })}
              {text('city', 'City', { required: true })}
              {text('state', 'State or province')}
              {text('country', 'Country', { required: true })}
              {text('postalCode', 'Postal code')}
              {text('locationMapUrl', 'Location map link', { wide: true, placeholder: 'https://maps.google.com/...' })}
              {text('latitude', 'Latitude', { type: 'number', placeholder: '18.9441' })}
              {text('longitude', 'Longitude', { type: 'number', placeholder: '72.8236' })}
              {text('corporateAddress', 'Corporate address', { wide: true })}
            </FormSection>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <FormSection title="Contact" subtitle="Phone numbers for guests">
              {text('primaryPhone', 'Primary phone number')}
              {text('secondaryPhone', 'Secondary phone number')}
              {text('website', 'Website', { wide: true, type: 'url', placeholder: 'https://www.example.com/' })}
            </FormSection>

            <FormSection title="Billing & operations" subtitle="Currency, tax and booking behaviour">
              {select('defaultCurrency', 'Currency', CURRENCY_OPTIONS, { required: true })}
              {text('checkoutToleranceValue', 'Checkout tolerance (minutes)', { type: 'number' })}
              {select('taxType', 'Tax type', TAX_TYPE_OPTIONS, { empty: 'Select tax type' })}
              {text('gstn', 'GSTN', { upper: true })}
              {flag('ignoreDecimalInBillSettlement', 'Ignore decimal places in bill settlement', 'Bills are settled in whole amounts')}
              {flag('autoConfirmBookings', 'Auto confirm bookings', 'New bookings are confirmed without a manual step')}
            </FormSection>

            <FormSection title="Marketing & listings" subtitle="Tracking tags and OTA listing names">
              {text('googleAnalyticsTag', 'Google Analytics tag')}
              {text('metaPixel', 'Meta pixel')}
              {text('tripAdvisorListingName', 'Tripadvisor listing name')}
              {text('tripAdvisorPropertyId', 'Tripadvisor property id')}
              {text('googleListingName', 'Google listing name')}
              {text('trivagoListingName', 'Trivago listing name')}
            </FormSection>
          </div>
        </div>

        {canEdit ? (
          <UnsavedBar dirty={dirty} saving={saving} onSave={() => void handleSave()} onDiscard={() => setForm(baseline)} />
        ) : null}
      </div>
    </fieldset>
  );
}
