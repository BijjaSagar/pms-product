import { request } from './http';
import type { UserRoleKey } from './authApi';

/**
 * Anyone who can sign in. `role` is the role they hold: a Relationship Manager is a user with the role RM,
 * not a separate kind of account.
 */
export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: UserRoleKey;
  /** The role as it reads on screen, e.g. "Relationship Manager". */
  roleLabel: string;
  /** Staff only: their department at the property. */
  department: string | null;
  /** The owner company (owner people) or property (staff) the person belongs to. */
  scopeName: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  /** Relationship Managers only: how many owners they may look after, and how many they do. */
  maxOwners: number | null;
  ownerCount: number | null;
  /** Owners only: their company, and the Relationship Manager looking after it (null when the platform does). */
  ownerId: string | null;
  rmId: string | null;
  rmName: string | null;
  createdAt: string;
}

/** The password is shown once, to whoever created the account; the person replaces it at first sign-in. */
export type NewUser = UserRow & { temporaryPassword: string };

export type AssignableRole = Extract<UserRoleKey, 'RM' | 'OWNER' | 'SUPPORT'>;

/** Roles the Super Super Admin can give a user here. Property staff are added by the property's own team. */
export const ASSIGNABLE_ROLES: ReadonlyArray<{ role: AssignableRole; label: string }> = [
  { role: 'RM', label: 'Relationship manager' },
  { role: 'OWNER', label: 'Owner' },
  { role: 'SUPPORT', label: 'Support' },
];

/** What a new user needs: an RM a limit, an Owner a company (an existing one, or the name of a new one under an optional manager). */
export type NewUserInput =
  | { name: string; email: string; role: 'RM'; maxOwners: number }
  | { name: string; email: string; role: 'SUPPORT' }
  | { name: string; email: string; role: 'OWNER'; ownerId: string }
  | { name: string; email: string; role: 'OWNER'; companyName: string; rmId: string | null };

/** Super Super Admin only. */
export const userApi = {
  list: (role?: UserRoleKey) => request<UserRow[]>(role ? `/users?role=${role}` : '/users'),
  create: (body: NewUserInput) => request<NewUser>('/users', body),
  /** `rmId` is for an Owner and moves their whole company to that manager (null for none). */
  update: (id: string, body: { name?: string; maxOwners?: number; isActive?: boolean; rmId?: string | null }) => request<UserRow>(`/users/${id}`, body, 'PATCH'),
  resetPassword: (id: string) => request<{ temporaryPassword: string }>(`/users/${id}/reset-password`, {}),
};
