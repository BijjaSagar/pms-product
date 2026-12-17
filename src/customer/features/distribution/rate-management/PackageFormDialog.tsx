import { useCallback, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, Checkbox, TextField } from '../../../../shared/components/ui/primitives';
import { requireActivePropertyId } from '../../../../shared/services/propertyAccess';
import {
  type PackageCategorySelection,
  type PackageConditions,
  type RateOccupancy,
  type RatePackage,
  type RatePackageInput,
  type RateWeekDay,
} from '../../../../shared/services/rateManagementApi';
import { roomListingApi } from '../../../../shared/services/roomListingApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { useMealPlans } from '../../../../shared/services/useMealPlans';
import { DEFAULT_PACKAGE_COLOR, OCCUPANCIES, WEEK_DAYS } from './data';

interface Props {
  initial?: RatePackage | null;
  onClose: () => void;
  onSubmit: (input: RatePackageInput) => Promise<void>;
}

const DAYS = WEEK_DAYS as RateWeekDay[];
const ALL_OCCUPANCIES = OCCUPANCIES as RateOccupancy[];

function defaultConditions(): PackageConditions {
  return {
    cutOffDays: { enabled: false, value: 1 },
    lastMinute: { enabled: false, value: 1 },
    maxBookings: { enabled: false, value: 10 },
    checkInRange: { enabled: false, from: '', to: '' },
    checkOutRange: { enabled: false, from: '', to: '' },
    stayDaysOfWeek: { enabled: false, days: [...DAYS] },
    applicableOnPayAtHotel: false,
  };
}

function HelpTip({ text }: { text: string }) {
  return (
    <span title={text} aria-label={text} className="inline-flex cursor-help items-center text-ink-muted">
      <Lucide.HelpCircle size={14} />
    </span>
  );
}

function ConditionToggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
          : 'border-border bg-muted-surface'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-3.5 w-3.5 rounded-full bg-surface shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function ConditionRow({
  label,
  tip,
  enabled,
  onToggle,
  children,
}: {
  label: string;
  tip: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-2 py-1.5 sm:grid-cols-[200px_48px_minmax(0,1fr)] sm:gap-3">
      <div className="flex items-center gap-1.5 sm:justify-end sm:text-right">
        <span className="text-label font-semibold text-ink">{label}</span>
        <HelpTip text={tip} />
      </div>
      <div className="flex items-center">
        <ConditionToggle checked={enabled} label={label} onChange={onToggle} />
      </div>
      <div className="min-w-0 text-label text-ink-muted">{children}</div>
    </div>
  );
}

export function PackageFormDialog({ initial, onClose, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [color, setColor] = useState(initial?.color ?? DEFAULT_PACKAGE_COLOR);
  const [prorata, setProrata] = useState(initial?.prorata ?? false);
  const [losLinked, setLosLinked] = useState(initial?.losLinked ?? false);
  const [enablePayAtHotel, setEnablePayAtHotel] = useState(initial?.enablePayAtHotel ?? true);
  const [overrideInclusions, setOverrideInclusions] = useState(initial?.overrideInclusions ?? false);
  const [overrideTcs, setOverrideTcs] = useState(initial?.overrideTcs ?? false);
  const [showAtBookingEngine, setShowAtBookingEngine] = useState(initial?.showAtBookingEngine ?? true);
  const [bookingCreationFrom, setBookingCreationFrom] = useState(initial?.bookingCreationFrom ?? '');
  const [bookingCreationTo, setBookingCreationTo] = useState(initial?.bookingCreationTo ?? '');
  const [categorySelections, setCategorySelections] = useState<Record<string, PackageCategorySelection>>(
    () => initial?.categorySelections ?? {},
  );
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(null);
  const [conditions, setConditions] = useState<PackageConditions>(() => initial?.conditions ?? defaultConditions());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadCategories = useCallback(() => roomListingApi.list(requireActivePropertyId()), []);
  const categoriesResource = useApiResource(loadCategories);
  const mealPlans = useMealPlans();
  const categories = (categoriesResource.data ?? []).map((room) => ({
    id: room.id,
    name: room.name,
    mealPlans: mealPlans.inOrder(room.mealPlans ?? []),
  }));

  // A meal plan unticked in Room Setup since the package was saved is left out of it.
  const offeredSelections = () =>
    Object.fromEntries(
      Object.entries(categorySelections).map(([id, selection]) => {
        const offered = categories.find((category) => category.id === id)?.mealPlans;
        if (!offered) return [id, selection];
        const kept = selection.mealPlans.filter((code) => offered.includes(code));
        return [id, { ...selection, mealPlans: kept.length ? kept : offered }];
      }),
    );

  const toggleCategory = (categoryId: string, mealPlans: string[]) => {
    setCategorySelections((previous) => {
      if (previous[categoryId]) {
        const next = { ...previous };
        delete next[categoryId];
        return next;
      }
      return {
        ...previous,
        [categoryId]: { mealPlans: [...mealPlans], occupancies: [...ALL_OCCUPANCIES] },
      };
    });
  };

  const toggleCategoryMealPlan = (categoryId: string, mealPlan: string) => {
    setCategorySelections((previous) => {
      const current = offeredSelections()[categoryId] ?? { mealPlans: [], occupancies: [...ALL_OCCUPANCIES] };
      const exists = current.mealPlans.includes(mealPlan);
      const nextMeals = exists ? current.mealPlans.filter((m) => m !== mealPlan) : [...current.mealPlans, mealPlan];
      if (nextMeals.length === 0) {
        const next = { ...previous };
        delete next[categoryId];
        return next;
      }
      return { ...previous, [categoryId]: { ...current, mealPlans: nextMeals } };
    });
  };

  const toggleCategoryOccupancy = (categoryId: string, mealPlans: string[], occupancy: RateOccupancy) => {
    setCategorySelections((previous) => {
      const current = previous[categoryId] ?? { mealPlans: [...mealPlans], occupancies: [] };
      const exists = current.occupancies.includes(occupancy);
      const nextOccs = exists ? current.occupancies.filter((o) => o !== occupancy) : [...current.occupancies, occupancy];
      if (nextOccs.length === 0) {
        const next = { ...previous };
        delete next[categoryId];
        return next;
      }
      return { ...previous, [categoryId]: { ...current, occupancies: nextOccs } };
    });
  };

  const toggleStayDay = (day: RateWeekDay) => {
    setConditions((previous) => {
      const exists = previous.stayDaysOfWeek.days.includes(day);
      const days = exists
        ? previous.stayDaysOfWeek.days.filter((d) => d !== day)
        : [...previous.stayDaysOfWeek.days, day];
      return { ...previous, stayDaysOfWeek: { ...previous.stayDaysOfWeek, days } };
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Enter a package name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        color,
        prorata,
        losLinked,
        enablePayAtHotel,
        overrideInclusions,
        overrideTcs,
        showAtBookingEngine,
        bookingCreationFrom,
        bookingCreationTo,
        categorySelections: offeredSelections(),
        conditions,
      });
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not save package.');
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={initial ? 'Edit Package' : 'Packages'}
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" form="package-form" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save' : 'Create'}
          </Button>
        </>
      )}
    >
      <form id="package-form" onSubmit={(event) => { void handleSubmit(event); }} className="flex flex-col gap-4">
        <p className="text-body text-ink-secondary">
          Please select the occupancies and meal plans for the Rates need to be defined:
        </p>

        <div className="flex flex-col gap-3">
          <label className="grid grid-cols-[110px_minmax(0,260px)] items-center gap-3 text-label font-semibold text-ink">
            Name
            <TextField
              value={name}
              onChange={(event) => { setName(event.target.value); setError(''); }}
              placeholder="Package name"
              autoFocus
            />
          </label>

          <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-3 text-label font-semibold text-ink">
            <label htmlFor="package-color-code">Color Code</label>
            <div className="flex items-center gap-3">
              <input
                id="package-color-code"
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-8 w-10 cursor-pointer rounded border border-border bg-surface p-0.5"
              />
              <span aria-hidden="true" className="h-6 w-6 rounded border border-border" style={{ background: color }} />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <Checkbox label="Prorata" checked={prorata} onChange={(event) => setProrata(event.target.checked)} />
            <HelpTip text="Calculate package price proportionally across stay nights." />
          </div>
          <div className="flex items-center gap-1.5">
            <Checkbox
              label="Length of Stay Linked Page"
              checked={losLinked}
              onChange={(event) => setLosLinked(event.target.checked)}
            />
            <HelpTip text="Link this package to length-of-stay pricing rules." />
          </div>
          <div className="flex items-center gap-1.5">
            <Checkbox
              label="Enable Pay At Hotel"
              checked={enablePayAtHotel}
              onChange={(event) => setEnablePayAtHotel(event.target.checked)}
            />
            <HelpTip text="Allow guests to pay for this package at the property." />
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            <Checkbox
              label="Override other inclusions"
              checked={overrideInclusions}
              onChange={(event) => setOverrideInclusions(event.target.checked)}
            />
            <HelpTip text="Replace default room inclusions with this package's inclusions." />
          </div>
          <div className="flex items-center gap-1.5">
            <Checkbox
              label="Override other T&Cs"
              checked={overrideTcs}
              onChange={(event) => setOverrideTcs(event.target.checked)}
            />
            <HelpTip text="Replace default property terms and conditions for this package." />
          </div>
          <div className="flex items-center gap-1.5">
            <Checkbox
              label="Show At Booking Engine"
              checked={showAtBookingEngine}
              onChange={(event) => setShowAtBookingEngine(event.target.checked)}
            />
            <HelpTip text="Display this package on the direct booking engine." />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-label text-ink">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            Booking creation date range <HelpTip text="Restrict when bookings for this package can be created." /> :
          </span>
          <TextField
            type="date"
            aria-label="Booking creation from"
            value={bookingCreationFrom}
            onChange={(event) => setBookingCreationFrom(event.target.value)}
            className="w-[155px]"
          />
          <TextField
            type="date"
            aria-label="Booking creation to"
            value={bookingCreationTo}
            onChange={(event) => setBookingCreationTo(event.target.value)}
            className="w-[155px]"
          />
        </div>

        <div className="divide-y divide-border border-y border-border">
          {categoriesResource.data === null ? (
            <p className="py-3 text-label text-ink-muted">Loading room categories…</p>
          ) : categories.length === 0 ? (
            <p className="py-3 text-label text-ink-muted">No room categories found.</p>
          ) : (
            categories.map((category) => {
              const selected = Boolean(categorySelections[category.id]);
              const selection = offeredSelections()[category.id];
              const expanded = expandedCategoryId === category.id;
              return (
                <div key={category.id} className="py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        aria-label={`Select ${category.name}`}
                        checked={selected}
                        onChange={() => toggleCategory(category.id, category.mealPlans)}
                      />
                      <button
                        type="button"
                        onClick={() => setExpandedCategoryId(expanded ? null : category.id)}
                        className="cursor-pointer bg-transparent p-0 text-left text-label font-semibold text-[var(--color-primary)] hover:underline"
                      >
                        {category.name}
                      </button>
                    </div>
                    {selected && selection && (
                      <span className="text-caption text-ink-muted">
                        {selection.mealPlans.length > 0 && `${selection.mealPlans.map(mealPlans.nameOf).join(', ')} · `}
                        {selection.occupancies.length} occupancies
                      </span>
                    )}
                  </div>
                  {expanded && (
                    <div className="mt-2 ml-6 flex flex-col gap-2 rounded-lg border border-border bg-muted-surface p-2.5">
                      {category.mealPlans.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-caption font-semibold text-ink-secondary">Meal Plans:</span>
                          {category.mealPlans.map((mealPlan) => (
                            <Checkbox
                              key={mealPlan}
                              label={mealPlans.nameOf(mealPlan)}
                              checked={selection?.mealPlans.includes(mealPlan) ?? false}
                              onChange={() => toggleCategoryMealPlan(category.id, mealPlan)}
                            />
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-caption font-semibold text-ink-secondary">Occupancies:</span>
                        {ALL_OCCUPANCIES.map((occupancy) => (
                          <Checkbox
                            key={occupancy}
                            label={occupancy}
                            checked={selection?.occupancies.includes(occupancy) ?? false}
                            onChange={() => toggleCategoryOccupancy(category.id, category.mealPlans, occupancy)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <h3 className="border-b border-border pb-2 text-body font-semibold uppercase tracking-wide text-ink-secondary">
            Additional Conditions
          </h3>

          <ConditionRow
            label="Cut Off Days"
            tip="Minimum days before check-in required to book this package."
            enabled={conditions.cutOffDays.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, cutOffDays: { ...p.cutOffDays, enabled } }))}
          >
            {conditions.cutOffDays.enabled ? (
              <div className="flex items-center gap-2">
                <TextField
                  type="number"
                  min={0}
                  aria-label="Cut Off Days value"
                  value={conditions.cutOffDays.value}
                  onChange={(e) => setConditions((p) => ({ ...p, cutOffDays: { ...p.cutOffDays, value: Math.max(0, Number(e.target.value)) } }))}
                  className="w-24"
                />
                <span>days before check-in</span>
              </div>
            ) : 'Not applicable.'}
          </ConditionRow>

          <ConditionRow
            label="Last Minute"
            tip="Maximum days before check-in when this last-minute package becomes available."
            enabled={conditions.lastMinute.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, lastMinute: { ...p.lastMinute, enabled } }))}
          >
            {conditions.lastMinute.enabled ? (
              <div className="flex items-center gap-2">
                <TextField
                  type="number"
                  min={0}
                  aria-label="Last Minute value"
                  value={conditions.lastMinute.value}
                  onChange={(e) => setConditions((p) => ({ ...p, lastMinute: { ...p.lastMinute, value: Math.max(0, Number(e.target.value)) } }))}
                  className="w-24"
                />
                <span>days before check-in</span>
              </div>
            ) : 'Not applicable.'}
          </ConditionRow>

          <ConditionRow
            label="No. of Times Package Can Be Booked"
            tip="Cap total bookings allowed for this package."
            enabled={conditions.maxBookings.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, maxBookings: { ...p.maxBookings, enabled } }))}
          >
            {conditions.maxBookings.enabled ? (
              <div className="flex items-center gap-2">
                <TextField
                  type="number"
                  min={1}
                  aria-label="Max package bookings"
                  value={conditions.maxBookings.value}
                  onChange={(e) => setConditions((p) => ({ ...p, maxBookings: { ...p.maxBookings, value: Math.max(1, Number(e.target.value)) } }))}
                  className="w-24"
                />
                <span>bookings max</span>
              </div>
            ) : 'Infinite.'}
          </ConditionRow>

          <ConditionRow
            label="Check-in date range"
            tip="Limit package availability to specific check-in dates."
            enabled={conditions.checkInRange.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, checkInRange: { ...p.checkInRange, enabled } }))}
          >
            {conditions.checkInRange.enabled ? (
              <div className="flex flex-wrap items-center gap-2">
                <TextField
                  type="date"
                  aria-label="Check-in range from"
                  value={conditions.checkInRange.from}
                  onChange={(e) => setConditions((p) => ({ ...p, checkInRange: { ...p.checkInRange, from: e.target.value } }))}
                  className="w-[148px]"
                />
                <TextField
                  type="date"
                  aria-label="Check-in range to"
                  value={conditions.checkInRange.to}
                  onChange={(e) => setConditions((p) => ({ ...p, checkInRange: { ...p.checkInRange, to: e.target.value } }))}
                  className="w-[148px]"
                />
              </div>
            ) : 'Applied to all check-in dates.'}
          </ConditionRow>

          <ConditionRow
            label="Check-out date range"
            tip="Limit package availability to specific check-out dates."
            enabled={conditions.checkOutRange.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, checkOutRange: { ...p.checkOutRange, enabled } }))}
          >
            {conditions.checkOutRange.enabled ? (
              <div className="flex flex-wrap items-center gap-2">
                <TextField
                  type="date"
                  aria-label="Check-out range from"
                  value={conditions.checkOutRange.from}
                  onChange={(e) => setConditions((p) => ({ ...p, checkOutRange: { ...p.checkOutRange, from: e.target.value } }))}
                  className="w-[148px]"
                />
                <TextField
                  type="date"
                  aria-label="Check-out range to"
                  value={conditions.checkOutRange.to}
                  onChange={(e) => setConditions((p) => ({ ...p, checkOutRange: { ...p.checkOutRange, to: e.target.value } }))}
                  className="w-[148px]"
                />
              </div>
            ) : 'Applied to all check-out dates.'}
          </ConditionRow>

          <ConditionRow
            label="Stay days of the week"
            tip="Select which days of the week this package applies to."
            enabled={conditions.stayDaysOfWeek.enabled}
            onToggle={(enabled) => setConditions((p) => ({ ...p, stayDaysOfWeek: { ...p.stayDaysOfWeek, enabled } }))}
          >
            {conditions.stayDaysOfWeek.enabled ? (
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((day) => {
                  const active = conditions.stayDaysOfWeek.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleStayDay(day)}
                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-caption font-semibold transition-colors ${
                        active
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                          : 'border-border bg-surface text-ink-secondary hover:bg-muted-surface'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            ) : 'Applied to all days of the week.'}
          </ConditionRow>

          <ConditionRow
            label="Applicable on Pay@Hotel"
            tip="Apply this package when Pay@Hotel is chosen."
            enabled={conditions.applicableOnPayAtHotel}
            onToggle={(enabled) => setConditions((p) => ({ ...p, applicableOnPayAtHotel: enabled }))}
          >
            {conditions.applicableOnPayAtHotel ? 'Applicable on Pay@Hotel.' : 'Not applicable.'}
          </ConditionRow>
        </div>

        {error && <p className="text-label font-medium text-danger-text" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
