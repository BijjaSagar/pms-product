/*
 * How a date looks, everywhere: day first, short month ("25 Dec 2026"), and a 12-hour clock ("01:05 PM").
 * They take a date (YYYY-MM-DD), which no time zone may move, or an instant, shown on the reader's clock.
 */
const at = (value: string | number | Date): Date =>
  typeof value === 'string' && value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);

type Shown = string | number | Date | null | undefined;

const show = (value: Shown, format: (date: Date) => string): string => {
  if (value === null || value === undefined || value === '') return '—';
  const date = at(value);
  return Number.isNaN(date.getTime()) ? String(value) : format(date);
};

/** "25 Dec 2026" */
export const showDate = (value: Shown): string =>
  show(value, (date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));

/** "25 Dec" for a day this year, "2 Jan 2027" for any other, so two years never look alike. */
export const showDay = (value: Shown): string =>
  show(value, (date) => (date.getFullYear() === new Date().getFullYear() ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : showDate(date)));

/** "01:05 PM" */
export const showTime = (value: Shown): string =>
  show(value, (date) => date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));

/** "25 Dec 2026, 01:05 PM" */
export const showDateTime = (value: Shown): string => show(value, (date) => `${showDate(date)}, ${showTime(date)}`);

/** "12 Dec – 25 Dec 2026", or both years when they differ. */
export const showRange = (from: string, to: string): string =>
  `${from.slice(0, 4) === to.slice(0, 4) ? showDate(from).replace(/ \d{4}$/, '') : showDate(from)} – ${showDate(to)}`;

/** How long ago an instant was, as "just now", "5 min ago", "3 h ago" or "2 d ago"; a week or more as a calendar date. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d ago`;
  return showDate(iso);
}

/** Shifts an ISO date (YYYY-MM-DD) by whole days, computed in UTC. */
export function shiftDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Today (YYYY-MM-DD) on the clock of the person using the app: what "today" means on the front-office screens. */
export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
