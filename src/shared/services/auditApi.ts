import { store } from '../mocks/store';
import { request } from './http';
import { requireActivePropertyId } from './propertyAccess';
import { isServerProperty } from './serverProperty';
import { showDateTime } from '../utils/date';

export interface AuditEventRow {
  id: string; action: string; resourceType: string; resourceId: string | null; outcome: string;
  reason: string | null; actorName: string | null; createdAt: string;
  /** What staff know the record by, such as a booking code; the id itself is not for people to read. */
  reference?: string | null;
  /** The guest's ID, on what happened to the guest rather than to a booking. */
  guestCode?: string | null;
  /** The instant itself, for grouping by day; `createdAt` is already written out. */
  at?: string;
  reservationId?: string | null;
  actorRole?: string | null;
  /** What changed, or what something new was made with. */
  changes?: ActivityDetail[];
  /** The payments this step put on the booking. */
  payments?: ActivityPayment[];
}
/** A payment of an entry; `number` is its place in the booking's payment list, from 1. */
export interface ActivityPayment { number: number; amount: string; method: string; reference: string | null }
/** One fact of an entry. A change has `from` as well as `to`. */
export interface ActivityDetail { label: string; kind: 'text' | 'money' | 'date'; from?: string | null; to: string | null }
export interface AuditEventsResult { total: number; returned: number; limit: number; rows: AuditEventRow[] }

/** An entry of the guest_activity table. */
interface ServerActivity {
  id: string; action: string; reference: string | null; detail: string | null; actorName: string | null; createdAt: string;
  // Absent from a server that has not been updated yet.
  guestCode?: string | null; reservationId?: string | null; actorRole?: string | null; changes?: ActivityDetail[]; payments?: ActivityPayment[];
}

/** "27 Nov 2026, 10:05", on the clock of the person reading it. */
const shownAt = (iso: string) =>
  showDateTime(iso);

export const auditApi = {
  list: async (limit = 20) => store.auditEvents(limit),
  /** A server property's log is kept in the guest_activity table, so it survives a reload; a demo property's is in memory. */
  forGuest: async (guestId: string, limit = 200): Promise<AuditEventsResult> => {
    const propertyId = requireActivePropertyId();
    if (!isServerProperty(propertyId)) return store.guestAuditEvents(guestId, limit);
    const all = await request<ServerActivity[]>(`/properties/${propertyId}/guests/${guestId}/activity`);
    const rows = all.slice(0, limit).map((entry): AuditEventRow => ({
      id: entry.id, action: entry.action, resourceType: entry.action.split('.')[0], resourceId: null, outcome: 'SUCCESS',
      reason: entry.detail, actorName: entry.actorName, createdAt: shownAt(entry.createdAt), reference: entry.reference, guestCode: entry.guestCode,
      at: entry.createdAt, reservationId: entry.reservationId, actorRole: entry.actorRole, changes: entry.changes, payments: entry.payments,
    }));
    return { total: all.length, returned: rows.length, limit, rows };
  },
  export: () => '/audit-log/export.csv',
};
