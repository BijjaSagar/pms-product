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

export interface PosCatalogItem {
  id: string;
  /** Short code the waiter types. */
  code: number;
  name: string;
  category: string;
  /** Before tax, e.g. "320.00". */
  price: string;
  taxRate: number;
  stationId: string;
  available: boolean;
}

/** What a property sells with: its set-up and menu. */
export interface PosCatalog {
  outlets: { id: string; name: string }[];
  stations: { id: string; name: string }[];
  printers: { id: string; name: string; stationId: string }[];
  /** `joinedTo` is the main table of one merged with it. */
  tables: { id: string; name: string; outletId: string; seats: number; joinedTo: string | null }[];
  categories: { id: string; name: string }[];
  items: PosCatalogItem[];
}

export interface PosItemInput {
  name: string;
  category: string;
  price: number;
  taxRate: number;
  stationId: string;
}

export type PosSetupList = 'outlets' | 'stations' | 'printers' | 'tables' | 'categories';

type OrderTypeCode = 'DINE_IN' | 'DELIVERY' | 'ROOM' | 'PICK_UP';

/** A running order as the server holds it. */
export interface PosOrderRow {
  id: string;
  /** What it was opened with. */
  key: string;
  number: number;
  outletId: string;
  tableId: string | null;
  /** For a room order: the stay it is billed to, and "Room 101". */
  reservationId: string | null;
  room: string | null;
  orderType: OrderTypeCode;
  version: number;
  billAsked: boolean;
  discountPercent: number;
  discountReason: string;
  customer: string;
  phone: string;
  guests: number | null;
  note: string;
  waiter: string;
  openedAt: number;
  lines: { id: string; itemId: string; name: string; price: string; taxRate: number; stationId: string; qty: number; sent: boolean; note: string }[];
}

/** What a screen may still change: the details and the lines not yet sent. */
export interface PosOrderDraft {
  orderType: OrderTypeCode;
  billAsked: boolean;
  customer?: string;
  phone?: string;
  guests?: number;
  note?: string;
  lines: { id: string; itemId: string; qty: number; note: string }[];
}

export interface PosTicketRow {
  id: string;
  number: number;
  stationId: string;
  station: string;
  table: string | null;
  orderNumber: number;
  orderType: OrderTypeCode;
  status: 'NEW' | 'PREPARING' | 'READY';
  note: string;
  at: number;
  items: { name: string; qty: number; note: string }[];
}

export type Tender = 'CASH' | 'CARD' | 'UPI' | 'ROOM';

/** A checked-in stay a bill can be charged to. */
export interface PosGuestRow {
  reservationId: string;
  bookingCode: string;
  guestName: string;
  rooms: string;
  billedTo: 'GUEST' | 'COMPANY';
}
export type CashKind = 'PAID_IN' | 'PAID_OUT' | 'DROP';

/** A paid bill as the server stored it. */
export interface PosBillRow {
  id: string;
  number: string;
  outletId: string;
  orderNumber: number;
  orderType: OrderTypeCode;
  table: string | null;
  discountPercent: number;
  total: string;
  lines: { name: string; qty: number; price: string; taxRate: number }[];
  payments: { tender: Tender; amount: string }[];
  /** These two only for a room charge. */
  room: string | null;
  guest: string | null;
  refund: { reason: string; by: string } | null;
}

export interface PosSalesGroup {
  name: string;
  bills: number;
  sales: string;
}

export interface PosReport {
  totals: { bills: number; refunds: number; billed: string; refunded: string; discounts: string; sales: string };
  byOutlet: PosSalesGroup[];
  byDay: PosSalesGroup[];
  byHour: PosSalesGroup[];
  byType: PosSalesGroup[];
  items: { name: string; qty: number; sales: string }[];
  financial: {
    tax: { rate: number; taxable: string; tax: string }[];
    payments: { tender: Tender; amount: string }[];
    exceptions: { at: number; kind: 'VOID' | 'DISCOUNT' | 'REFUND'; what: string; amount: string | null; reason: string; by: string; approvedBy: string | null }[];
    shifts: {
      id: string;
      outlet: string;
      closedAt: number;
      closedBy: string | null;
      openingFloat: string;
      expected: string;
      counted: string;
      variance: string;
      handedOver: string | null;
      entry: string | null;
    }[];
  } | null;
}

export interface PosShiftRow {
  id: string;
  outletId: string;
  outlet: string;
  open: boolean;
  openingFloat: string;
  openedBy: string;
  openedAt: number;
  closedAt: number | null;
  counted: string | null;
  /** Told only once the shift is closed. */
  expected: string | null;
  sales: { cash: string; card: string; upi: string; room: string };
  /** The Petty Cash entry this shift's cash went into. */
  handover: { amount: string; entry: string } | null;
  movements: { id: string; kind: CashKind; amount: string; reason: string; by: string }[];
}

/** A manager's PIN, given for one action. */
export interface PosApproval {
  approverId: string;
  pin: string;
}

export interface PosApprovalRow {
  id: string;
  action: 'VOID' | 'DISCOUNT' | 'REFUND';
  status: 'WAITING' | 'APPROVED' | 'REFUSED';
  orderId: string;
  lineId: string | null;
  label: string;
  reason: string;
  by: string;
  decidedBy: string | null;
}

export interface PosApprovalsView {
  hasPin: boolean;
  approvers: { id: string; name: string }[];
  requests: PosApprovalRow[];
}

export interface PosDay {
  date: string;
  closed: { at: number; by: string } | null;
  openOrders: number;
  openShifts: number;
  waiting: number;
  totals: { bills: number; refunds: number; sales: string; cash: string; card: string; upi: string; room: string };
}

const on = (date?: string) => (date ? `?${new URLSearchParams({ date })}` : '');

export const posApi = {
  approvals: {
    view: (propertyId: string) => request<PosApprovalsView>(`${base(propertyId)}/approvals`),
    setPin: (propertyId: string, pin: string) => request<void>(`${base(propertyId)}/me/pin`, { pin }, 'PUT'),
    ask: (propertyId: string, body: { orderId: string; lineId: string; reason: string }) => request<void>(`${base(propertyId)}/approvals`, body),
    decide: (propertyId: string, id: string, approve: boolean) => request<void>(`${base(propertyId)}/approvals/${id}`, { approve }),
  },
  day: {
    /** A day is YYYY-MM-DD; today when left out, here and for the bills. */
    view: (propertyId: string, date?: string) => request<PosDay>(`${base(propertyId)}/day${on(date)}`),
    close: (propertyId: string, date: string) => request<PosDay>(`${base(propertyId)}/day/close`, { date }),
    reopen: (propertyId: string, date: string, reason: string) => request<PosDay>(`${base(propertyId)}/day/reopen`, { date, reason }),
  },
  bills: {
    list: (propertyId: string, date?: string) => request<PosBillRow[]>(`${base(propertyId)}/bills${on(date)}`),
    inHouse: (propertyId: string) => request<PosGuestRow[]>(`${base(propertyId)}/in-house`),
    refund: (propertyId: string, billId: string, body: { reason: string; approval?: PosApproval }) =>
      request<PosBillRow>(`${base(propertyId)}/bills/${billId}/refund`, body),
    discount: (propertyId: string, orderId: string, body: { percent: number; reason: string; approval?: PosApproval }) =>
      request<void>(`${base(propertyId)}/orders/${orderId}/discount`, body, 'PUT'),
    /** Pays the whole bill and frees the table; the same key again records nothing more. */
    settle: (propertyId: string, orderId: string, key: string, body: { total: number; payments: { tender: Tender; amount: number }[]; reservationId?: string }) =>
      request<PosBillRow>(`${base(propertyId)}/orders/${orderId}/bill`, body, 'POST', { 'Idempotency-Key': key }),
  },
  /** Read-only figures from the stored bills; `financial` is null without the financial report permission. */
  reports: (propertyId: string, query: { from: string; to: string; outletId?: string }) =>
    request<PosReport>(`${base(propertyId)}/reports?${new URLSearchParams(query.outletId ? query : { from: query.from, to: query.to })}`),
  /** What the menu has on sale, for adding to a booking. */
  bookingAddons: (propertyId: string) => request<{ id: string; name: string; category: string; price: string }[]>(`${base(propertyId)}/booking-addons`),
  shifts: {
    handover: (propertyId: string, shiftId: string, amount: number) => request<PosShiftRow>(`${base(propertyId)}/shifts/${shiftId}/handover`, { amount }),
    list: (propertyId: string) => request<PosShiftRow[]>(`${base(propertyId)}/shifts`),
    open: (propertyId: string, outletId: string, openingFloat: number) =>
      request<PosShiftRow>(`${base(propertyId)}/outlets/${outletId}/shifts`, { openingFloat }),
    move: (propertyId: string, shiftId: string, key: string, body: { kind: CashKind; amount: number; reason: string }) =>
      request<PosShiftRow>(`${base(propertyId)}/shifts/${shiftId}/cash-movements`, body, 'POST', { 'Idempotency-Key': key }),
    close: (propertyId: string, shiftId: string, counted: number) =>
      request<PosShiftRow>(`${base(propertyId)}/shifts/${shiftId}/close`, { counted }),
  },
  /** Occupied rooms an order can be billed to. */
  rooms: (propertyId: string) => request<{ reservationId: string; room: string }[]>(`${base(propertyId)}/rooms`),
  orders: {
    open: (propertyId: string) => request<PosOrderRow[]>(`${base(propertyId)}/orders`),
    create: (propertyId: string, key: string, body: PosOrderDraft & { outletId: string; tableId?: string; reservationId?: string; room?: string }) =>
      request<{ order: PosOrderRow }>(`${base(propertyId)}/orders`, body, 'POST', { 'Idempotency-Key': key }),
    /** `order` is null when nothing was left on it. */
    save: (propertyId: string, id: string, body: PosOrderDraft & { version: number }) =>
      request<{ order: PosOrderRow | null }>(`${base(propertyId)}/orders/${id}`, body, 'PUT'),
    /** `otherId` joins `tableId`, and an order on it moves over. */
    merge: (propertyId: string, tableId: string, otherId: string) => request<void>(`${base(propertyId)}/tables/${tableId}/merge`, { tableId: otherId }),
    /** `tableIds` is every table the guests will sit at; the first holds the order. */
    move: (propertyId: string, tableId: string, tableIds: string[]) => request<void>(`${base(propertyId)}/tables/${tableId}/move`, { tableIds }),
    separate: (propertyId: string, tableId: string) => request<void>(`${base(propertyId)}/tables/${tableId}/separate`, {}),
    send: (propertyId: string, id: string) => request<{ order: PosOrderRow; stations: string[] }>(`${base(propertyId)}/orders/${id}/send`, {}),
    voidOne: (propertyId: string, id: string, lineId: string, body: { reason: string; approval?: PosApproval }) =>
      request<{ order: PosOrderRow | null }>(`${base(propertyId)}/orders/${id}/lines/${lineId}/void`, body),
  },
  tickets: {
    open: (propertyId: string) => request<PosTicketRow[]>(`${base(propertyId)}/kots`),
    move: (propertyId: string, id: string, status: 'PREPARING' | 'READY' | 'SERVED') =>
      request<void>(`${base(propertyId)}/kots/${id}`, { status }, 'PATCH'),
  },
  catalog: (propertyId: string) => request<PosCatalog>(`${base(propertyId)}/catalog`),
  setup: {
    add: (propertyId: string, list: PosSetupList, body: { name: string; stationId?: string; outletId?: string; seats?: number }) =>
      request<{ id: string }>(`${base(propertyId)}/${list}`, body),
    rename: (propertyId: string, list: 'outlets' | 'categories', id: string, name: string) =>
      request<{ id: string }>(`${base(propertyId)}/${list}/${id}`, { name }, 'PATCH'),
    updateTable: (propertyId: string, id: string, body: { name: string; seats: number }) =>
      request<{ id: string }>(`${base(propertyId)}/tables/${id}`, body, 'PATCH'),
    remove: (propertyId: string, list: PosSetupList, id: string) => request<void>(`${base(propertyId)}/${list}/${id}`, undefined, 'DELETE'),
  },
  items: {
    create: (propertyId: string, body: PosItemInput) => request<PosCatalogItem>(`${base(propertyId)}/items`, body),
    update: (propertyId: string, id: string, body: PosItemInput) => request<PosCatalogItem>(`${base(propertyId)}/items/${id}`, body, 'PATCH'),
    setAvailable: (propertyId: string, id: string, available: boolean) =>
      request<PosCatalogItem>(`${base(propertyId)}/items/${id}/availability`, { available }, 'PATCH'),
  },
  /** For the POS Admin (and whoever stands above them): the POS roles of a property and the people in them. */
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
