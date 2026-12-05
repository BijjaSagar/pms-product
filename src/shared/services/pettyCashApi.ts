import { request, requestBlob, uploadFile } from './http';

/**
 * Petty cash of one property (`pms-backend` `/properties/:id/petty-cash`). Server only: there is no demo copy.
 * Amounts arrive as "1234.50" strings, the way the server keeps them.
 */

export type FundStatus = 'NOT_SET_UP' | 'NOT_OPEN' | 'OPEN';
export type RequestStatus = 'PENDING' | 'PENDING_OWNER' | 'APPROVED' | 'PAID' | 'SETTLED' | 'POSTED' | 'REJECTED' | 'CANCELLED';

export interface CountRow {
  id: string;
  date: string;
  counted: string;
  book: string;
  variance: string;
  denominations: Record<string, number> | null;
  note: string | null;
  countedBy: string;
  countedAt: string;
}

export interface FundView {
  status: FundStatus;
  currency: string;
  voucherLimit: string | null;
  floatCap: string | null;
  lowBalanceThreshold: string | null;
  floatAmount: string;
  balance: string;
  custodian: { id: string; name: string | null } | null;
  openedAt: string | null;
  limitsSetAt: string | null;
  today: string;
  lastCount: CountRow | null;
  alerts: { type: 'LOW_BALANCE' | 'COUNT_MISSING'; message: string }[];
  spentToday: string;
  waiting: number;
}

/** What someone who may only raise requests is told about the fund. */
export type FundBrief = Pick<FundView, 'status' | 'currency' | 'voucherLimit'>;

export interface Category {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface Voucher {
  id: string;
  code: string;
  billAmount: string;
  changeReturned: string;
  expenseCategoryId: string;
  expenseCategory: string;
  vendorName: string | null;
  billReference: string | null;
  billDate: string;
  settledBy: string;
  settledAt: string;
  correctsVoucherId: string | null;
  correctionReason: string | null;
  postedBy: string | null;
  postedAt: string | null;
}

export interface VoucherRow extends Voucher {
  requestId: string;
  requestCode: string;
  purpose: string;
  requesterName: string;
}

export interface Attachment {
  id: string;
  kind: 'REQUEST' | 'BILL';
  contentType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
}

export interface CashRequest {
  id: string;
  code: string;
  purpose: string;
  notes: string | null;
  amount: string;
  expenseCategoryId: string | null;
  status: RequestStatus;
  aboveLimit: boolean;
  requestedBy: string;
  requesterName: string;
  createdAt: string;
  approvedBy: string | null;
  approverRole: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  paidBy: string | null;
  paidAt: string | null;
  voucher: Voucher | null;
  voucherHistory: Voucher[];
  attachments: Attachment[];
  /** What the signed-in person may do with it next, as the server decides. */
  can: { decide: boolean; cancel: boolean; pay: boolean; settle: boolean; attach: boolean };
}

export interface Replenishment {
  id: string;
  number: number;
  status: 'REQUESTED' | 'RELEASED' | 'REJECTED';
  requestedAmount: string;
  note: string | null;
  requestedBy: string;
  requestedAt: string;
  releasedAmount: string | null;
  source: 'CASH' | 'BANK' | null;
  reference: string | null;
  releasedBy: string | null;
  releasedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

export interface LedgerEntry {
  id: string;
  number: number;
  date: string;
  type: 'FUND_OPEN' | 'DISBURSEMENT' | 'CHANGE_RETURNED' | 'REPLENISHMENT' | 'COUNT_VARIANCE' | 'CORRECTION';
  direction: 'IN' | 'OUT';
  amount: string;
  balanceAfter: string;
  narration: string;
  requestId: string | null;
  voucherId: string | null;
  createdBy: string;
  createdAt: string;
}

export interface Ledger {
  openingBalance: string;
  closingBalance: string;
  entries: LedgerEntry[];
}

export interface Summary {
  disbursed: string;
  changeReturned: string;
  replenished: string;
  countShortage: string;
  countExcess: string;
  spent: string;
  spentPosted: string;
  spentNotPosted: string;
  vouchersToPost: number;
  byCategory: { id: string; name: string; amount: string; vouchers: number }[];
  requestsWaiting: Partial<Record<RequestStatus, number>>;
}

export interface OwnerWaiting {
  id: string;
  propertyId: string;
  propertyName: string;
  currency: string;
  code: string;
  purpose: string;
  amount: string;
  requesterName: string;
  requestedBy: string;
  createdAt: string;
}

export interface SettleInput {
  billAmount: number;
  changeReturned: number;
  expenseCategoryId: string;
  vendorName?: string;
  billReference?: string;
  billDate: string;
}

const base = (propertyId: string) => `/properties/${propertyId}/petty-cash`;
const query = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') search.set(key, String(value));
  return search.size > 0 ? `?${search}` : '';
};

export const pettyCashApi = {
  fund: (propertyId: string) => request<FundView | FundBrief>(`${base(propertyId)}/fund`),
  setLimits: (propertyId: string, body: { voucherLimit: number; floatCap: number; lowBalanceThreshold: number | null }) =>
    request<FundView>(`${base(propertyId)}/fund/limits`, body, 'PUT'),
  open: (propertyId: string, body: { floatAmount: number; custodianId: string }) => request<FundView>(`${base(propertyId)}/fund/open`, body),
  updateFund: (propertyId: string, body: { floatAmount?: number; custodianId?: string }) => request<FundView>(`${base(propertyId)}/fund`, body, 'PATCH'),

  categories: (propertyId: string) => request<Category[]>(`${base(propertyId)}/expense-categories`),
  addCategory: (propertyId: string, name: string) => request<Category[]>(`${base(propertyId)}/expense-categories`, { name }),
  updateCategory: (propertyId: string, id: string, body: { name?: string; isActive?: boolean }) =>
    request<Category[]>(`${base(propertyId)}/expense-categories/${id}`, body, 'PATCH'),

  requests: (propertyId: string, filter: { status?: RequestStatus; mine?: boolean } = {}) =>
    request<CashRequest[]>(`${base(propertyId)}/requests${query(filter)}`),
  request: (propertyId: string, id: string) => request<CashRequest>(`${base(propertyId)}/requests/${id}`),
  /** `key` makes a retried send create one request. */
  raise: (propertyId: string, body: { purpose: string; amount: number; expenseCategoryId?: string; notes?: string }, key: string) =>
    request<CashRequest>(`${base(propertyId)}/requests`, { ...body, idempotencyKey: key }),
  approve: (propertyId: string, id: string) => request<CashRequest>(`${base(propertyId)}/requests/${id}/approve`, {}),
  reject: (propertyId: string, id: string, reason: string) => request<CashRequest>(`${base(propertyId)}/requests/${id}/reject`, { reason }),
  cancel: (propertyId: string, id: string) => request<CashRequest>(`${base(propertyId)}/requests/${id}/cancel`, {}),
  pay: (propertyId: string, id: string) => request<CashRequest>(`${base(propertyId)}/requests/${id}/pay`, {}),
  settle: (propertyId: string, id: string, body: SettleInput) => request<CashRequest>(`${base(propertyId)}/requests/${id}/settle`, body),
  attach: (propertyId: string, id: string, kind: 'REQUEST' | 'BILL', file: File) =>
    uploadFile<CashRequest>(`${base(propertyId)}/requests/${id}/attachments?kind=${kind}`, file),
  attachment: (propertyId: string, attachmentId: string) => requestBlob(`${base(propertyId)}/attachments/${attachmentId}`),

  vouchers: (propertyId: string, status?: 'SETTLED' | 'POSTED') => request<VoucherRow[]>(`${base(propertyId)}/vouchers${query({ status })}`),
  post: (propertyId: string, voucherIds: string[]) => request<VoucherRow[]>(`${base(propertyId)}/vouchers/post`, { voucherIds }),
  correct: (propertyId: string, voucherId: string, body: SettleInput & { reason: string }) =>
    request<CashRequest>(`${base(propertyId)}/vouchers/${voucherId}/correct`, body),

  counts: (propertyId: string) => request<CountRow[]>(`${base(propertyId)}/counts`),
  count: (propertyId: string, body: { countedAmount: number; note?: string }) => request<CountRow>(`${base(propertyId)}/counts`, body),

  replenishments: (propertyId: string) => request<Replenishment[]>(`${base(propertyId)}/replenishments`),
  askTopUp: (propertyId: string, body: { amount?: number; note?: string }) => request<Replenishment>(`${base(propertyId)}/replenishments`, body),
  release: (propertyId: string, id: string, body: { amount: number; source: 'CASH' | 'BANK'; reference?: string }) =>
    request<Replenishment>(`${base(propertyId)}/replenishments/${id}/release`, body),
  rejectTopUp: (propertyId: string, id: string, reason: string) => request<Replenishment>(`${base(propertyId)}/replenishments/${id}/reject`, { reason }),

  ledger: (propertyId: string, range: { from?: string; to?: string } = {}) => request<Ledger>(`${base(propertyId)}/ledger${query(range)}`),
  summary: (propertyId: string, range: { from?: string; to?: string } = {}) => request<Summary>(`${base(propertyId)}/reports/summary${query(range)}`),

  waitingForOwner: (ownerId: string) => request<OwnerWaiting[]>(`/owners/${ownerId}/petty-cash/pending`),
};

/** "1234.50" as a number, for arithmetic and formatting. */
export const amount = (value: string | null | undefined): number => (value ? Number(value) : 0);
