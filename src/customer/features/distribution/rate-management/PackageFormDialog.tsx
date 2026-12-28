import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Field } from '../../../../shared/components/ui/controls';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, NumberInput, TextField } from '../../../../shared/components/ui/primitives';
import { requireActivePropertyId } from '../../../../shared/services/propertyAccess';
import type { PackageConditions, RatePackage, RatePackageInput } from '../../../../shared/services/rateManagementApi';
import { roomListingApi } from '../../../../shared/services/roomListingApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { useMealPlans } from '../../../../shared/services/useMealPlans';
import { ColourField } from './ColourField';
import { FormSection, SettingRow, ToggleChip } from './FormParts';
import { PackageRooms } from './package-form/PackageRooms';
import { PackageSummary } from './package-form/PackageSummary';
import { DAYS, newPackageForm, problemsOf, type PackageForm, type PackageRoom } from './package-form/packageText';

interface Props {
  initial?: RatePackage | null;
  onClose: () => void;
  onSubmit: (input: RatePackageInput) => Promise<void>;
}

function DateRange({ name, from, to, onChange }: { name: string; from: string; to: string; onChange: (range: { from: string; to: string }) => void }) {
  return (
    <>
      <TextField type="date" aria-label={`${name}, first day`} value={from} max={to || undefined} onChange={(event) => onChange({ from: event.target.value, to })} className="w-40" />
      <span className="text-ink-secondary">to</span>
      <TextField type="date" aria-label={`${name}, last day`} value={to} min={from || undefined} onChange={(event) => onChange({ from, to: event.target.value })} className="w-40" />
    </>
  );
}

/** Adds a package or changes one: the form on the left, what it comes to in words on the right. */
export function PackageFormDialog({ initial, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<PackageForm>(() => (initial ? { ...initial, limitBookingDates: Boolean(initial.bookingCreationFrom || initial.bookingCreationTo) } : newPackageForm()));
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadRooms = useCallback(() => roomListingApi.list(requireActivePropertyId()), []);
  const roomList = useApiResource(loadRooms);
  const mealPlans = useMealPlans();
  const rooms: PackageRoom[] = (roomList.data ?? []).map((room) => ({ id: room.id, name: room.name, mealPlans: mealPlans.inOrder(room.mealPlans ?? []) }));

  // A meal plan unticked in Settings since the package was saved is left out of it.
  const offered: PackageForm = {
    ...form,
    categorySelections: Object.fromEntries(Object.entries(form.categorySelections).map(([id, selection]) => {
      const meals = rooms.find((room) => room.id === id)?.mealPlans;
      if (!meals) return [id, selection];
      const kept = meals.filter((code) => selection.mealPlans.includes(code));
      return [id, { ...selection, mealPlans: kept.length > 0 ? kept : meals }];
    })),
  };
  const problems = problemsOf(offered, rooms);
  const shown = tried ? problems : {};
  const { conditions } = form;

  const set = (changes: Partial<PackageForm>) => setForm((previous) => ({ ...previous, ...changes }));
  const setLimit = <K extends 'cutOffDays' | 'lastMinute' | 'maxBookings' | 'checkInRange' | 'checkOutRange' | 'stayDaysOfWeek'>(key: K, changes: Partial<PackageConditions[K]>) =>
    setForm((previous) => ({ ...previous, conditions: { ...previous.conditions, [key]: { ...previous.conditions[key], ...changes } } }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(problems).length > 0) {
      const fields = event.currentTarget as HTMLFormElement;
      requestAnimationFrame(() => {
        if (problems.name) fields.scrollIntoView({ block: 'start' });
        // Date fields keep an empty alert of their own.
        else [...fields.querySelectorAll('[role="alert"]')].find((note) => note.textContent)?.scrollIntoView({ block: 'center' });
      });
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: form.name.trim(),
        color: form.color,
        prorata: form.prorata,
        losLinked: form.losLinked,
        enablePayAtHotel: form.enablePayAtHotel,
        overrideInclusions: form.overrideInclusions,
        overrideTcs: form.overrideTcs,
        showAtBookingEngine: form.showAtBookingEngine,
        bookingCreationFrom: form.limitBookingDates ? form.bookingCreationFrom : '',
        bookingCreationTo: form.limitBookingDates ? form.bookingCreationTo : '',
        categorySelections: offered.categorySelections,
        conditions: { ...conditions, applicableOnPayAtHotel: form.enablePayAtHotel && conditions.applicableOnPayAtHotel },
      });
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not save the package.');
      setSaving(false);
    }
  };

  const number = (key: 'cutOffDays' | 'lastMinute' | 'maxBookings', label: string, min: number) => (
    <NumberInput whole min={min} aria-label={label} value={conditions[key].value} onChange={(value) => setLimit(key, { value })} className="w-20" />
  );

  return (
    <Modal
      open xl onClose={onClose} title={initial ? 'Edit package' : 'New package'}
      footer={
        <>
          {error || Object.keys(shown).length > 0 ? <p role="alert" className="min-w-0 basis-full self-center text-label font-medium text-danger-text sm:flex-1 sm:basis-0">{error || 'Check the marked fields'}</p> : null}
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" form="package-form" disabled={saving}>{saving ? 'Saving…' : initial ? 'Save changes' : 'Create package'}</Button>
        </>
      }
    >
      <form id="package-form" noValidate onSubmit={(event) => { void submit(event); }} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Package name" required error={shown.name}>
              <TextField value={form.name} maxLength={120} autoFocus placeholder="For example Weekend getaway" onChange={(event) => set({ name: event.target.value })} />
            </Field>
            <ColourField value={form.color} onChange={(color) => set({ color })} />
          </div>

          <PackageRooms
            rooms={rooms} loading={roomList.data === null} failed={roomList.error} mealName={mealPlans.nameOf} error={shown.rooms}
            selections={offered.categorySelections} onChange={(categorySelections) => set({ categorySelections })}
          />

          <FormSection title="Limits">
            <ul className="grid gap-x-6 sm:grid-cols-2">
              <SettingRow title="Booking dates" text="When guests can make the booking" on={form.limitBookingDates} onChange={(limitBookingDates) => set({ limitBookingDates })} error={shown.bookingDates}>
                <DateRange name="Booking dates" from={form.bookingCreationFrom} to={form.bookingCreationTo} onChange={({ from, to }) => set({ bookingCreationFrom: from, bookingCreationTo: to })} />
              </SettingRow>
              <SettingRow title="Arrival dates" text="When the stay can start" on={conditions.checkInRange.enabled} onChange={(enabled) => setLimit('checkInRange', { enabled })} error={shown.arrival}>
                <DateRange name="Arrival dates" {...conditions.checkInRange} onChange={(range) => setLimit('checkInRange', range)} />
              </SettingRow>
              <SettingRow title="Departure dates" text="When the stay can end" on={conditions.checkOutRange.enabled} onChange={(enabled) => setLimit('checkOutRange', { enabled })} error={shown.departure}>
                <DateRange name="Departure dates" {...conditions.checkOutRange} onChange={(range) => setLimit('checkOutRange', range)} />
              </SettingRow>
              <SettingRow title="Days of the week" text="The days a guest can stay" on={conditions.stayDaysOfWeek.enabled} onChange={(enabled) => setLimit('stayDaysOfWeek', { enabled })} error={shown.days}>
                <div role="group" aria-label="Days of the week" className="flex flex-wrap gap-1">
                  {DAYS.map((day) => {
                    const on = conditions.stayDaysOfWeek.days.includes(day);
                    return <ToggleChip key={day} on={on} onToggle={() => setLimit('stayDaysOfWeek', { days: DAYS.filter((item) => (item === day ? !on : conditions.stayDaysOfWeek.days.includes(item))) })}>{day}</ToggleChip>;
                  })}
                </div>
              </SettingRow>
              <SettingRow title="Book in advance" text="The fewest days between booking and arrival" on={conditions.cutOffDays.enabled} onChange={(enabled) => setLimit('cutOffDays', { enabled })}>
                At least {number('cutOffDays', 'Days in advance', 0)} days before arrival
              </SettingRow>
              <SettingRow title="Last minute" text="Only on sale shortly before arrival" on={conditions.lastMinute.enabled} onChange={(enabled) => setLimit('lastMinute', { enabled })} error={shown.lastMinute}>
                Within {number('lastMinute', 'Last-minute days', 0)} days of arrival
              </SettingRow>
              <SettingRow title="Number of bookings" text="How often it can be sold in all" on={conditions.maxBookings.enabled} onChange={(enabled) => setLimit('maxBookings', { enabled })}>
                Stop after {number('maxBookings', 'Most bookings', 1)} bookings
              </SettingRow>
            </ul>
          </FormSection>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormSection title="Price and payment">
              <ul>
                <SettingRow title="Share over the nights" text="The price is worked out per night of the stay" on={form.prorata} onChange={(prorata) => set({ prorata })} />
                <SettingRow title="Follow the length of stay" text="Uses the length-of-stay prices" on={form.losLinked} onChange={(losLinked) => set({ losLinked })} />
                <SettingRow title="Pay at the hotel" text="Guests can pay when they arrive" on={form.enablePayAtHotel} onChange={(enablePayAtHotel) => set({ enablePayAtHotel })} />
                {form.enablePayAtHotel ? (
                  <SettingRow
                    title="Apply to pay-at-hotel bookings" text="Used when the guest chooses to pay at the hotel" on={conditions.applicableOnPayAtHotel}
                    onChange={(applicableOnPayAtHotel) => set({ conditions: { ...conditions, applicableOnPayAtHotel } })}
                  />
                ) : null}
              </ul>
            </FormSection>
            <FormSection title="Shown to guests">
              <ul>
                <SettingRow title="Booking website" text="Offered in the hotel's booking engine" on={form.showAtBookingEngine} onChange={(showAtBookingEngine) => set({ showAtBookingEngine })} />
                <SettingRow title="Own inclusions" text="Replace what the room includes" on={form.overrideInclusions} onChange={(overrideInclusions) => set({ overrideInclusions })} />
                <SettingRow title="Own terms and conditions" text="Replace the hotel's terms" on={form.overrideTcs} onChange={(overrideTcs) => set({ overrideTcs })} />
              </ul>
            </FormSection>
          </div>
        </div>
        <PackageSummary form={offered} rooms={rooms} mealName={mealPlans.nameOf} />
      </form>
    </Modal>
  );
}
