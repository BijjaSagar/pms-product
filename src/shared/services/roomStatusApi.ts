import { request } from './http';

/** One room on the housekeeping board. */
export interface RoomStatusRow {
  roomId: string;
  roomNumber: string;
  floor: number;
  category: string;
  statusId: string;
  /** The built-in meaning of the room's status, or null for one the hotel added. */
  statusKind: string | null;
  /** A guest is checked in. */
  occupied: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

const path = (propertyId: string) => `/properties/${propertyId}/housekeeping/room-status`;

/** Where every room stands. Only properties the server knows have it. */
export const roomStatusApi = {
  list: (propertyId: string) => request<RoomStatusRow[]>(path(propertyId)),
  set: (propertyId: string, roomId: string, statusId: string) =>
    request<{ roomId: string; statusId: string }>(`${path(propertyId)}/${roomId}`, { statusId }, 'PUT'),
  /** A pass makes the room Inspected; a fail makes it Dirty again with an urgent re-clean job. */
  inspect: (propertyId: string, roomId: string, result: 'PASS' | 'FAIL', note?: string) =>
    request<{ roomId: string; result: string }>(`${path(propertyId)}/${roomId}/inspection`, { result, ...(note ? { note } : {}) }, 'POST'),
};
