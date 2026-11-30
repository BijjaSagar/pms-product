import { request } from './http';
import type { PropertyStatus } from './ownerApi';

/** The key a property is waiting to be activated with. Never the key itself: only its last four characters. */
export interface WaitingKey {
  last4: string;
  issuedAt: string;
  expiresAt: string;
  expired: boolean;
}

/** One property in the Super Super Admin's queue. */
export interface ApprovalRow {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string | null;
  country: string;
  status: PropertyStatus;
  numberOfFloors: number;
  roomCount: number;
  categoryCount: number;
  ownerId: string;
  ownerName: string;
  rmId: string | null;
  rmName: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  key: WaitingKey | null;
}

export interface ReviewManager {
  id: string;
  name: string;
  maxOwners: number;
  ownerCount: number;
  /** False when giving this manager the owner would go past their limit. */
  hasRoom: boolean;
  /** Already looks after this property's owner. */
  isCurrent: boolean;
}

/** Everything the reviewer needs to judge a property. */
export interface ApprovalReview {
  id: string;
  name: string;
  code: string;
  status: PropertyStatus;
  city: string;
  state: string | null;
  country: string;
  defaultCurrency: string;
  numberOfFloors: number;
  totalRooms: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  owner: { id: string; name: string; isActive: boolean; rmId: string | null; rmName: string | null; people: Array<{ name: string; email: string; isActive: boolean }> };
  categories: Array<{ id: string; name: string; roomCount: number }>;
  floors: Array<{ floor: number; rooms: Array<{ roomNumber: string; categoryId: string; category: string }> }>;
  managers: ReviewManager[];
  key: WaitingKey | null;
}

/** A key just issued. `key` is shown once and is in no later reply. */
export interface IssuedKey {
  propertyId: string;
  status: 'PENDING_ACTIVATION';
  key: string;
  last4: string;
  expiresAt: string;
}

export type KeyStatus = 'ISSUED' | 'USED' | 'REVOKED' | 'EXPIRED';

export interface ActivationKeyRow {
  id: string;
  propertyId: string;
  propertyName: string;
  ownerId: string;
  ownerName: string;
  last4: string;
  status: KeyStatus;
  issuedAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

/** Super Super Admin only: the properties waiting for review, approval with a manager and a key, and the keys. */
export const approvalApi = {
  queue: (status?: PropertyStatus) => request<ApprovalRow[]>(`/platform/property-approvals${status ? `?status=${status}` : ''}`),
  review: (propertyId: string) => request<ApprovalReview>(`/platform/property-approvals/${propertyId}`),
  approve: (propertyId: string, rmId: string) => request<IssuedKey & { manager: { id: string; name: string } }>(`/platform/properties/${propertyId}/approve`, { rmId }),
  reject: (propertyId: string, reason: string) => request<{ propertyId: string; status: 'REJECTED' }>(`/platform/properties/${propertyId}/reject`, { reason }),
  reissue: (propertyId: string) => request<IssuedKey>(`/platform/properties/${propertyId}/activation-key/reissue`, {}),
  keys: () => request<ActivationKeyRow[]>('/platform/activation-keys'),
  revokeKey: (keyId: string) => request<{ id: string; status: 'REVOKED' }>(`/platform/activation-keys/${keyId}/revoke`, {}),
};

/** The owner's side: switch an approved property on, or send a rejected one back for review. */
export const activationApi = {
  activate: (propertyId: string, key: string) => request<{ propertyId: string; status: 'ACTIVE' }>(`/properties/${propertyId}/activate`, { key }),
  resubmit: (propertyId: string) => request<{ propertyId: string; status: 'PENDING_REVIEW' }>(`/properties/${propertyId}/resubmit`, {}),
};
