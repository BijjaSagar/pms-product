import type { StayBooking } from '../reservations/StayStepControls';
import type { Booking, Guarantee } from '../../../shared/services/deskApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { shiftDate } from '../../../shared/utils/date';
import type { BadgeTone } from '../../../shared/utils/status';

const HOTEL_ZONE = 'Asia/Kolkata';
const HOTEL_OFFSET = '+05:30';

export const rupees = (value: string | number): string => formatCurrency(Number(value));
export const plural = (count: number, word: string): string => `${count} ${count === 1 ? word : `${word}s`}`;
export const nightsOf = (row: { checkIn: string; checkOut: string }): number =>
  Math.max(1, Math.round((Date.parse(row.checkOut) - Date.parse(row.checkIn)) / 86_400_000));

/** "Thu 24 Dec". Midday, so the reader's own time zone cannot move the day. */
export const day = (iso: string): string => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const longDay = (iso: string): string => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** An instant as the hotel's own clock shows it: "2026-12-24T18:00", the form a date and time field takes. */
export const hotelClock = (iso: string | number | Date): string => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: HOTEL_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((item) => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`;
};
export const fromHotelClock = (value: string): string => new Date(`${value}:00${HOTEL_OFFSET}`).toISOString();
export const hotelToday = (): string => hotelClock(Date.now()).slice(0, 10);

/** "today 18:00", "tomorrow 12:00" or "Sat 26 Dec 18:00", on the hotel's clock. */
export function when(iso: string): string {
  const [date, time] = hotelClock(iso).split('T') as [string, string];
  const today = hotelToday();
  const name = date === today ? 'today' : date === shiftDate(today, 1) ? 'tomorrow' : date === shiftDate(today, -1) ? 'yesterday' : day(date);
  return `${name} ${time}`;
}

/** The moment free cancelling ends, or null when it has passed or never was. */
export const freeUntil = (terms: { freeUntil: string | null }): string | null =>
  terms.freeUntil && Date.parse(terms.freeUntil) > Date.now() ? when(terms.freeUntil) : null;

/** How long is left: "in 3 h 20 min". */
export function timeLeft(iso: string, now: number): string {
  const minutes = Math.floor((Date.parse(iso) - now) / 60_000);
  if (minutes < 0) return 'time is up';
  if (minutes < 60) return `${minutes} min left`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min left`;
  return `${Math.floor(minutes / 1440)} days left`;
}

export const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'On hold', tone: 'warning' },
  QUOTE: { label: 'Quote', tone: 'info' },
  WAITLIST: { label: 'Waitlist', tone: 'info' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  CHECKED_IN: { label: 'In house', tone: 'info' },
  CHECKED_OUT: { label: 'Checked out', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  NO_SHOW: { label: 'No-show', tone: 'danger' },
};
export const statusOf = (status: string) => STATUS[status] ?? { label: status, tone: 'neutral' as const };

export const GUARANTEE_TAG: Record<Guarantee, { label: string; tone: BadgeTone }> = {
  ADVANCE: { label: 'Advance paid', tone: 'success' },
  COMPANY: { label: 'Company guarantee', tone: 'success' },
  CHANNEL: { label: 'Paid through the channel', tone: 'success' },
  NONE: { label: 'No guarantee', tone: 'warning' },
};

export const SOURCES: Array<{ value: string; label: string; modes: string[] }> = [
  { value: 'Direct', label: 'Direct', modes: ['Phone', 'Walkin', 'Email', 'Whatsapp'] },
  { value: 'OTA', label: 'Travel site', modes: ['Booking.com', 'Expedia', 'Agoda', 'MakeMyTrip', 'Goibibo', 'Airbnb', 'Other OTA'] },
  { value: 'Agent', label: 'Travel agent', modes: [] },
  { value: 'Corp', label: 'Company', modes: [] },
  { value: 'Booking Engine', label: 'Hotel website', modes: [] },
  { value: 'GDS', label: 'GDS', modes: [] },
  { value: 'Meta', label: 'Search ad', modes: ['Google ads', 'Trivago', 'Tripadvisor'] },
];

/** "Deluxe · 204", "Deluxe, no room yet" or "2 × Deluxe": what the guest gets, as far as it is known. */
export function roomText(row: Pick<Booking, 'rooms'>): { main: string; type: string } {
  const types = new Map<string, number>();
  for (const line of row.rooms) types.set(line.roomCategory ?? 'Room', (types.get(line.roomCategory ?? 'Room') ?? 0) + 1);
  const type = [...types].map(([name, count]) => (count > 1 ? `${count} × ${name}` : name)).join(', ');
  const chosen = row.rooms.filter((line) => line.roomNumber && line.roomChosen).map((line) => line.roomNumber);
  if (chosen.length === 0) return { main: 'No room yet', type };
  return { main: chosen.length < row.rooms.length ? `${chosen.join(', ')} and ${row.rooms.length - chosen.length} to choose` : chosen.join(', '), type };
}
export const needsRoom = (row: Pick<Booking, 'rooms'>): boolean => row.rooms.some((line) => !line.roomChosen);

export const guestsText = (row: { adults: number; children: number }): string =>
  `${plural(row.adults, 'adult')}${row.children > 0 ? `, ${row.children} ${row.children === 1 ? 'child' : 'children'}` : ''}`;
export const stayText = (row: { checkIn: string; checkOut: string }): string => `${day(row.checkIn)} to ${day(row.checkOut)} · ${plural(nightsOf(row), 'night')}`;

/** The booking as the check-in, check-out and undo dialogs want it. */
export const stayBooking = (row: Booking): StayBooking => ({ recordId: row.id, code: row.bookingCode, guest: row.guestName, status: row.status, undoable: row.undoable });

const DAY_PRICE = 'Price of the day';
const MEALS: Record<string, string> = { EP: 'Room only', CP: 'Bed and breakfast', MAP: 'Half board', AP: 'Full board' };
export const planText = (row: Pick<Booking, 'rooms'>): string => {
  const line = row.rooms[0];
  return line ? [line.ratePlan ?? DAY_PRICE, line.mealPlan && (MEALS[line.mealPlan] ?? line.mealPlan)].filter(Boolean).join(' · ') : DAY_PRICE;
};
