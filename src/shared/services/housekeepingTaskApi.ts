import { request } from './http';

/** One cleaning job. */
export interface HousekeepingTask {
  id: string;
  roomId: string;
  roomNumber: string;
  floor: number | null;
  kind: 'DEPARTURE' | 'STAYOVER' | 'MANUAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
  priority: 'LOW' | 'NORMAL' | 'HIGH';
  assigneeId: string | null;
  assigneeName: string | null;
  note: string | null;
  version: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

/** A person who can be given a cleaning job. */
export interface HousekeepingStaff {
  id: string;
  name: string;
  department: string;
}

const path = (propertyId: string, rest = '') => `/properties/${propertyId}/housekeeping${rest}`;

/** Cleaning jobs. Only properties the server knows have them. */
export const housekeepingTaskApi = {
  list: (propertyId: string, query = '') => request<HousekeepingTask[]>(path(propertyId, `/tasks${query}`)),
  staff: (propertyId: string) => request<HousekeepingStaff[]>(path(propertyId, '/staff')),
  create: (propertyId: string, body: { roomId: string; assigneeId?: string; priority?: string; note?: string }) =>
    request<HousekeepingTask>(path(propertyId, '/tasks'), body, 'POST'),
  assign: (propertyId: string, taskId: string, assigneeId: string | null) =>
    request<HousekeepingTask>(path(propertyId, `/tasks/${taskId}/assignee`), { assigneeId }, 'PUT'),
  start: (propertyId: string, taskId: string) => request<HousekeepingTask>(path(propertyId, `/tasks/${taskId}/start`), {}, 'POST'),
  complete: (propertyId: string, taskId: string) => request<HousekeepingTask>(path(propertyId, `/tasks/${taskId}/complete`), {}, 'POST'),
  cancel: (propertyId: string, taskId: string) => request<HousekeepingTask>(path(propertyId, `/tasks/${taskId}/cancel`), {}, 'POST'),
};
