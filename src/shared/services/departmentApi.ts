import { request } from './http';

/** One area of the hotel workspace a department can be let into, and what it may do there. */
export interface PermissionArea {
  key: string;
  label: string;
  /** Lets the department open the area; every action needs it, and the server adds it with any action. */
  open: string;
  actions: { permission: string; label: string }[];
}

/** A department of one property that its staff can be placed in. */
export interface Department {
  id: string;
  /** Stable id, e.g. FRONT_OFFICE; what staff rows and `/auth/me` carry as the role. */
  key: string;
  name: string;
  description: string | null;
  permissions: string[];
  /** Property Admin: always holds every permission and cannot be deleted. */
  isSystem: boolean;
  staffCount: number;
  updatedAt: string;
}

export interface DepartmentInput {
  name: string;
  description?: string;
  permissions: string[];
}

const base = (propertyId: string) => `/properties/${propertyId}/departments`;

/** Super Super Admin and Relationship Managers only: a property's departments and what each may see and do. */
export const departmentApi = {
  areas: () => request<PermissionArea[]>('/permission-areas'),
  list: (propertyId: string) => request<Department[]>(base(propertyId)),
  create: (propertyId: string, body: DepartmentInput) => request<Department>(base(propertyId), body),
  update: (propertyId: string, id: string, body: Partial<DepartmentInput>) => request<Department>(`${base(propertyId)}/${id}`, body, 'PATCH'),
  remove: (propertyId: string, id: string) => request<void>(`${base(propertyId)}/${id}`, undefined, 'DELETE'),
};
