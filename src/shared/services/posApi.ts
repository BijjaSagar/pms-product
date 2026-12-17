import { request } from './http';
import type { NewStaff, StaffRole, StaffRow } from './staffApi';

export type PosPermission =
  | 'pos.read' | 'pos.manage' | 'pos.settle' | 'pos.shift' | 'pos.discount' | 'pos.void' | 'pos.approve' | 'pos.menu' | 'pos.setup'
  | 'kitchen.read' | 'kitchen.manage';

/** A role of the point of sale, e.g. "POS Waiter". */
export interface PosRole {
  id: string;
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  staffCount: number;
}

export interface PosRoleInput {
  name: string;
  description?: string;
  permissions: string[];
}

const base = (propertyId: string) => `/properties/${propertyId}/pos`;

/** For the POS Admin (and whoever stands above them): the POS roles of a property and the people in them. */
export const posApi = {
  roles: {
    list: (propertyId: string) => request<PosRole[]>(`${base(propertyId)}/roles`),
    create: (propertyId: string, body: PosRoleInput) => request<PosRole>(`${base(propertyId)}/roles`, body),
    update: (propertyId: string, id: string, body: Partial<PosRoleInput>) => request<PosRole>(`${base(propertyId)}/roles/${id}`, body, 'PATCH'),
    remove: (propertyId: string, id: string) => request<void>(`${base(propertyId)}/roles/${id}`, undefined, 'DELETE'),
  },
  /** The same calls as `staffApi`, limited to people in POS roles. */
  staff: {
    roles: (propertyId: string) => request<StaffRole[]>(`${base(propertyId)}/staff-roles`),
    list: (propertyId: string) => request<StaffRow[]>(`${base(propertyId)}/staff`),
    create: (propertyId: string, body: { name: string; email: string; role: string }) => request<NewStaff>(`${base(propertyId)}/staff`, body),
    update: (propertyId: string, userId: string, body: { name?: string; role?: string; isActive?: boolean }) =>
      request<StaffRow>(`${base(propertyId)}/staff/${userId}`, body, 'PATCH'),
    resetPassword: (propertyId: string, userId: string) => request<{ temporaryPassword: string }>(`${base(propertyId)}/staff/${userId}/reset-password`, {}),
  },
};
