import { store } from '../mocks/store';
import { request } from './http';
import { requireActivePropertyId } from './propertyAccess';
import { isServerProperty } from './serverProperty';

export interface DayEnquiryRow {
  id: string;
  date: string;
  guestName: string;
  phone: string;
  detail: string;
}
export interface DayLogSummaryRow {
  hasNote: boolean;
  enquiryCount: number;
}

interface DayNoteRow {
  date: string;
  note: string;
}

const path = (propertyId: string) => `/properties/${propertyId}/day-notes`;
const readNotes = (propertyId: string, from: string, to: string) =>
  request<DayNoteRow[]>(`${path(propertyId)}?${new URLSearchParams({ from, to })}`);

/**
 * Per-date notes and enquiries shown in the room calendar's date header. A server property's notes are kept in the
 * day_notes table; enquiries have no screen that adds one yet, so only a demonstration property has any.
 */
export const dayLogApi = {
  /** `dates` are consecutive days, first to last. */
  summary: async (dates: string[]): Promise<Record<string, DayLogSummaryRow>> => {
    const propertyId = requireActivePropertyId();
    const summary = store.dayLogSummary(dates);
    const [from, to] = [dates[0], dates.at(-1)];
    if (!isServerProperty(propertyId) || !from || !to) return summary;
    const noted = new Set((await readNotes(propertyId, from, to)).map((row) => row.date));
    return Object.fromEntries(dates.map((date) => [date, { enquiryCount: summary[date]?.enquiryCount ?? 0, hasNote: noted.has(date) }]));
  },
  note: async (date: string): Promise<string | null> => {
    const propertyId = requireActivePropertyId();
    if (!isServerProperty(propertyId)) return store.dayNote(date);
    return (await readNotes(propertyId, date, date))[0]?.note ?? null;
  },
  /** A blank note clears the day. */
  saveNote: async (date: string, text: string): Promise<void> => {
    const propertyId = requireActivePropertyId();
    if (isServerProperty(propertyId)) await request<DayNoteRow>(`${path(propertyId)}/${date}`, { note: text }, 'PUT');
    else store.saveDayNote(date, text);
  },
  enquiries: async (date: string) => store.dayEnquiries(date),
  removeEnquiry: async (id: string) => store.removeDayEnquiry(id),
};
