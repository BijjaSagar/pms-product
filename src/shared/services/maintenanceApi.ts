import { request } from './http';
import type { HousekeepingStaff } from './housekeepingTaskApi';

/** One repair or fault. */
export interface MaintenanceTicket {
  id: string;
  roomId: string | null;
  roomNumber: string | null;
  location: string | null;
  title: string;
  description: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CANCELLED';
  /** The room is out of service until this is resolved. */
  blocksRoom: boolean;
  blockedFrom: string | null;
  blockedTo: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  reportedBy: string;
  resolutionNote: string | null;
  version: number;
  createdAt: string;
  resolvedAt: string | null;
}

export interface NewTicket {
  roomId?: string;
  location?: string;
  title: string;
  description?: string;
  priority?: string;
  blocksRoom?: boolean;
  blockedFrom?: string;
  blockedTo?: string;
}

const path = (propertyId: string, rest = '') => `/properties/${propertyId}/housekeeping/maintenance${rest}`;

/** Repairs. Only properties the server knows have them. */
export const maintenanceApi = {
  list: (propertyId: string, status = '') => request<MaintenanceTicket[]>(path(propertyId, status ? `?status=${status}` : '')),
  staff: (propertyId: string) => request<HousekeepingStaff[]>(`/properties/${propertyId}/housekeeping/maintenance-staff`),
  report: (propertyId: string, body: NewTicket) => request<MaintenanceTicket>(path(propertyId), body, 'POST'),
  assign: (propertyId: string, id: string, assigneeId: string | null) =>
    request<MaintenanceTicket>(path(propertyId, `/${id}/assignee`), { assigneeId }, 'PUT'),
  start: (propertyId: string, id: string) => request<MaintenanceTicket>(path(propertyId, `/${id}/start`), {}, 'POST'),
  resolve: (propertyId: string, id: string, note?: string) =>
    request<MaintenanceTicket>(path(propertyId, `/${id}/resolve`), note ? { note } : {}, 'POST'),
  cancel: (propertyId: string, id: string) => request<MaintenanceTicket>(path(propertyId, `/${id}/cancel`), {}, 'POST'),
};
