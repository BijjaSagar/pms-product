import { request } from './http';

/** Something a guest left behind. */
export interface LostItem {
  id: string;
  description: string;
  roomId: string | null;
  roomNumber: string | null;
  foundAt: string | null;
  foundOn: string;
  foundBy: string;
  guestName: string | null;
  storage: string | null;
  status: 'KEPT' | 'RETURNED' | 'DISPOSED';
  closedTo: string | null;
  closingNote: string | null;
  closedOn: string | null;
  closedBy: string | null;
  version: number;
}

export interface NewLostItem {
  description: string;
  roomId?: string;
  foundAt?: string;
  foundOn?: string;
  guestName?: string;
  storage?: string;
}

const path = (propertyId: string, rest = '') => `/properties/${propertyId}/housekeeping/lost-found${rest}`;

/** Lost and found. Only properties the server knows have it. */
export const lostFoundApi = {
  list: (propertyId: string, status: LostItem['status'] = 'KEPT') => request<LostItem[]>(path(propertyId, `?status=${status}`)),
  log: (propertyId: string, body: NewLostItem) => request<LostItem>(path(propertyId), body, 'POST'),
  giveBack: (propertyId: string, id: string, handedTo: string, note?: string) =>
    request<LostItem>(path(propertyId, `/${id}/return`), { handedTo, ...(note ? { note } : {}) }, 'POST'),
  dispose: (propertyId: string, id: string, note?: string) => request<LostItem>(path(propertyId, `/${id}/dispose`), note ? { note } : {}, 'POST'),
};
