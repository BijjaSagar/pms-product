import { request } from './http';

/** Jobs raised in a period and how they went, per person and per kind. */
export interface HousekeepingWorkload {
  from: string;
  to: string;
  totals: { jobs: number; done: number; open: number; cancelled: number; completionRate: number; avgTurnaroundMinutes: number | null; avgCleaningMinutes: number | null };
  byKind: Array<{ kind: 'DEPARTURE' | 'STAYOVER' | 'MANUAL'; jobs: number; done: number; open: number }>;
  byPerson: Array<{ name: string | null; jobs: number; done: number; open: number; avgCleaningMinutes: number | null }>;
  inspections: { passed: number; failed: number };
  maintenance: { reported: number; resolved: number };
}

/** What is open right now. */
export interface HousekeepingToday {
  businessDate: string;
  rooms: { total: number; occupied: number; ready: number; dirty: number; toInspect: number; outOfService: number };
  jobs: { open: number; urgent: number; unassigned: number };
  maintenance: { open: number; urgent: number; blockingRooms: number };
}

const path = (propertyId: string, rest: string) => `/properties/${propertyId}/housekeeping/${rest}`;

/** Housekeeping numbers for the reports and the dashboard. Only properties the server knows have them. */
export const housekeepingReportApi = {
  workload: (propertyId: string, from: string, to: string) => request<HousekeepingWorkload>(path(propertyId, `report?${new URLSearchParams({ from, to })}`)),
  today: (propertyId: string) => request<HousekeepingToday>(path(propertyId, 'today')),
};
