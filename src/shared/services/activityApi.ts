import { request, requestBlob } from './http';

/** How far the reader's log reaches: the platform, their owners, their company, their property, or only themselves. */
export type ActivityScope = 'platform' | 'portfolio' | 'company' | 'property' | 'own';

export type ActivityCategory = 'access' | 'people' | 'property' | 'reservations' | 'rates' | 'money' | 'housekeeping' | 'pos' | 'support' | 'platform';

/** One thing somebody did, as the server recorded it. */
export interface ActivityEntry {
  id: string;
  createdAt: string;
  /** Dotted name, e.g. `reservation.cancel`. */
  action: string;
  /** The same as a sentence: "Cancelled a reservation". */
  summary: string;
  /** Which one: a guest's name, a booking code, a room. */
  subject: string | null;
  result: 'success' | 'failure';
  /** Name and role as they were at the time. `id` is null when nobody was signed in. */
  actor: { id: string | null; name: string; role: string };
  property: { id: string; name: string; code: string } | null;
  owner: { id: string; name: string } | null;
  targetType: string | null;
  targetId: string | null;
  /** What was recorded about it, without secrets; `before` and `after` hold a changed record in full. */
  detail: Record<string, unknown> | null;
  /** Null as well when the reader may not see where this person was. */
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface ActivityPage {
  scope: ActivityScope;
  canExport: boolean;
  data: ActivityEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ActivityFilter {
  propertyId?: string;
  /** Only entries that belong to no property. */
  noProperty?: boolean;
  /** Only what the reader did. */
  mine?: boolean;
  category?: ActivityCategory;
  result?: 'success' | 'failure';
  search?: string;
  /** ISO instants. */
  from?: string;
  to?: string;
}

/** The server puts no more than this many entries in one export, newest first. */
export const EXPORT_LIMIT = 10_000;

const queryOf = (query: object): string => {
  const given = Object.entries(query).filter(([, value]) => value !== undefined && value !== '');
  return given.length > 0 ? `?${new URLSearchParams(given.map(([key, value]) => [key, String(value)]))}` : '';
};

/** The activity log. The server decides how much of it the reader sees; the filters only narrow it. */
export const activityApi = {
  list: (query: ActivityFilter & { page?: number; pageSize?: number } = {}) => request<ActivityPage>(`/activity-log${queryOf(query)}`),
  exportCsv: (query: ActivityFilter = {}) => requestBlob(`/activity-log/export.csv${queryOf(query)}`),
};
