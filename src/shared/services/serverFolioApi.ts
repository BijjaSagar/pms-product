import { request } from './http';
import type { Invoice } from './stayApi';

export type FolioPayer = 'GUEST' | 'COMPANY';

export interface FolioSummary {
  id: string; reservationId: string; bookingCode: string; reservationStatus: string;
  guestName: string; companyName: string | null; payer: FolioPayer; status: 'OPEN' | 'SETTLED' | 'CLOSED';
  checkIn: string; checkOut: string; roomNumbers: string[];
  /** Posted charges, charges the stay will still post, money received, and what is left (negative: paid ahead). */
  postedTotal: string; pendingTotal: string; paidTotal: string; balance: string;
}

export interface FolioCharge {
  kind: string; date: string; description: string; amount: string; discountAmount: string; taxRate: number; taxAmount: string;
}

export interface FolioPayment {
  id: string; kind: 'PAYMENT' | 'REFUND'; mode: string; amount: string; reference: string | null; receivedBy: string; receivedAt: string;
}

export interface FolioDetail extends FolioSummary {
  createdAt?: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  guestAddress?: string | null;
  companyGst?: string | null;
  adults?: number;
  children?: number;
  bookingSource?: string | null;
  mealPlan?: string | null;
  ratePlan?: string | null;
  roomCategories?: string[];
  lines: Array<FolioCharge & { id: string; reversible: boolean; postedBy: string; postedAt: string }>;
  pending: FolioCharge[];
  payments: FolioPayment[];
  /** The numbered invoices of this folio, cancelled ones included. */
  invoices: Invoice[];
}

const folioPath = (propertyId: string, folioId: string) => `/properties/${propertyId}/folios/${folioId}`;

/** The folios of a server property (pms-backend billing module). Every action answers with the folio as it then stands. */
/** A stay that ended with money owed, which a manager allowed. */
export interface UnpaidStay { reservationId: string; bookingCode: string; guestName: string; balance: string; dueDate: string | null; reason: string; allowedBy: string }

export const serverFolioApi = {
  unpaid: (propertyId: string) => request<UnpaidStay[]>(`/properties/${propertyId}/reservations/unpaid`),
  list: (propertyId: string) => request<FolioSummary[]>(`/properties/${propertyId}/folios`),
  get: (propertyId: string, folioId: string) => request<FolioDetail>(folioPath(propertyId, folioId)),
  charge: (propertyId: string, folioId: string, body: { description: string; amount: number; idempotencyKey: string }) =>
    request<FolioDetail>(`${folioPath(propertyId, folioId)}/charges`, body),
  reverse: (propertyId: string, folioId: string, lineId: string, reason: string) =>
    request<FolioDetail>(`${folioPath(propertyId, folioId)}/lines/${lineId}/reverse`, { reason }),
  money: (propertyId: string, folioId: string, kind: 'payments' | 'refunds', body: { amount: number; method: string; reference: string; idempotencyKey: string }) =>
    request<FolioDetail>(`${folioPath(propertyId, folioId)}/${kind}`, body),
  settle: (propertyId: string, folioId: string) => request<FolioDetail>(`${folioPath(propertyId, folioId)}/settle`, {}),
  reopen: (propertyId: string, folioId: string, reason: string) => request<FolioDetail>(`${folioPath(propertyId, folioId)}/reopen`, { reason }),
};
