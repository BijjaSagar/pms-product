import type { PackageConditions, RateOccupancy, RatePackageInput, RateWeekDay } from '../../../../../shared/services/rateManagementApi';
import { showDate, showRange } from '../../../../../shared/utils/date';
import { DEFAULT_PACKAGE_COLOR, OCCUPANCIES, WEEK_DAYS } from '../data';

export const DAYS = WEEK_DAYS as RateWeekDay[];
export const ALL_OCCUPANCIES = OCCUPANCIES as RateOccupancy[];

/** A room category as the form offers it: the meal plans are those set for it in Settings. */
export interface PackageRoom { id: string; name: string; mealPlans: string[] }

export interface PackageForm extends RatePackageInput {
  /** The booking dates have no switch of their own in the saved package: no dates means no limit. */
  limitBookingDates: boolean;
}

export type PackageProblem = 'name' | 'rooms' | 'bookingDates' | 'arrival' | 'departure' | 'days' | 'lastMinute';

export function newPackageForm(): PackageForm {
  return {
    name: '',
    color: DEFAULT_PACKAGE_COLOR,
    prorata: false,
    losLinked: false,
    enablePayAtHotel: true,
    overrideInclusions: false,
    overrideTcs: false,
    showAtBookingEngine: true,
    limitBookingDates: false,
    bookingCreationFrom: '',
    bookingCreationTo: '',
    categorySelections: {},
    conditions: {
      cutOffDays: { enabled: false, value: 1 },
      lastMinute: { enabled: false, value: 1 },
      maxBookings: { enabled: false, value: 10 },
      checkInRange: { enabled: false, from: '', to: '' },
      checkOutRange: { enabled: false, from: '', to: '' },
      stayDaysOfWeek: { enabled: false, days: [...DAYS] },
      applicableOnPayAtHotel: false,
    },
  };
}

function rangeProblem(from: string, to: string): string | undefined {
  if (!from && !to) return 'Choose at least one date';
  return from && to && to < from ? 'The last day is before the first' : undefined;
}

/** What stops the package from being saved, by the part of the form it is shown at. */
export function problemsOf(form: PackageForm, rooms: PackageRoom[]): Partial<Record<PackageProblem, string>> {
  const { conditions } = form;
  const found: Partial<Record<PackageProblem, string | undefined>> = {
    name: form.name.trim() ? undefined : 'Enter a name',
    rooms: rooms.length > 0 && !rooms.some((room) => form.categorySelections[room.id]) ? 'Choose at least one room category' : undefined,
    bookingDates: form.limitBookingDates ? rangeProblem(form.bookingCreationFrom, form.bookingCreationTo) : undefined,
    arrival: conditions.checkInRange.enabled ? rangeProblem(conditions.checkInRange.from, conditions.checkInRange.to) : undefined,
    departure: conditions.checkOutRange.enabled ? rangeProblem(conditions.checkOutRange.from, conditions.checkOutRange.to) : undefined,
    days: conditions.stayDaysOfWeek.enabled && conditions.stayDaysOfWeek.days.length === 0 ? 'Choose at least one day' : undefined,
    lastMinute: conditions.cutOffDays.enabled && conditions.lastMinute.enabled && conditions.cutOffDays.value > conditions.lastMinute.value
      ? 'Shorter than the days in advance, so nobody could book' : undefined,
  };
  return Object.fromEntries(Object.entries(found).filter(([, text]) => text));
}

const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`;

/** "1 Jan – 31 Jan 2027", "From 1 Jan 2027" or "Until 31 Jan 2027"; null while no date is chosen. */
function rangeText(from: string, to: string): string | null {
  if (from && to) return showRange(from, to);
  if (from) return `From ${showDate(from)}`;
  return to ? `Until ${showDate(to)}` : null;
}

/** The limits that are on, in words, for the summary. */
export function limitLines(form: PackageForm): Array<{ label: string; text: string }> {
  const { cutOffDays, lastMinute, maxBookings, checkInRange, checkOutRange, stayDaysOfWeek }: PackageConditions = form.conditions;
  const lines: Array<[string, string | null]> = [
    ['Booked', form.limitBookingDates ? rangeText(form.bookingCreationFrom, form.bookingCreationTo) : null],
    ['Arrival', checkInRange.enabled ? rangeText(checkInRange.from, checkInRange.to) : null],
    ['Departure', checkOutRange.enabled ? rangeText(checkOutRange.from, checkOutRange.to) : null],
    ['Days', stayDaysOfWeek.enabled ? DAYS.filter((day) => stayDaysOfWeek.days.includes(day)).join(', ') || null : null],
    ['In advance', cutOffDays.enabled ? `At least ${days(cutOffDays.value)}` : null],
    ['Last minute', lastMinute.enabled ? `Within ${days(lastMinute.value)} of arrival` : null],
    ['Bookings', maxBookings.enabled ? `${maxBookings.value} at most` : null],
  ];
  return lines.flatMap(([label, text]) => (text ? [{ label, text }] : []));
}
