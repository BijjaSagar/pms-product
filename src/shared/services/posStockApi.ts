import { request } from './http';

export type StockUnit = 'KG' | 'G' | 'L' | 'ML' | 'PCS';
export type StockMoveKind = 'RECEIVED' | 'USED' | 'WASTED' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'COUNTED';

export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: StockUnit;
  /** For one unit, e.g. "320.00". */
  cost: string;
  active: boolean;
  /** Only the outlets that keep it. */
  levels: { outletId: string; qty: number; reorderLevel: number }[];
}

export interface StockItemInput {
  name: string;
  category: string;
  unit: StockUnit;
  cost: number;
  active?: boolean;
}

export interface StockCount {
  id: string;
  at: number;
  outlet: string;
  by: string;
  note: string;
  lines: { name: string; unit: StockUnit; expected: number; counted: number; difference: number; value: string }[];
}

export interface StockMovement {
  id: string;
  at: number;
  outlet: string;
  item: string;
  unit: StockUnit;
  kind: StockMoveKind;
  /** Below zero when stock went out. */
  qty: number;
  balance: number;
  value: string;
  note: string;
  by: string;
}

export interface StockSummary {
  totals: { received: string; used: string; wasted: string; difference: string };
  rows: {
    name: string;
    unit: StockUnit;
    opening: number;
    received: number;
    used: number;
    wasted: number;
    /** Between outlets; below zero when more left than came. */
    moved: number;
    difference: number;
    receivedValue: string;
    usedValue: string;
    wastedValue: string;
    differenceValue: string;
  }[];
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  gstin: string;
  note: string;
  active: boolean;
}

export type SupplierInput = Omit<Supplier, 'id' | 'active'> & { active?: boolean };

export interface Purchase {
  id: string;
  /** "PO-0001". */
  number: string;
  status: 'ORDERED' | 'PART_RECEIVED' | 'RECEIVED' | 'CANCELLED';
  supplier: string;
  outletId: string;
  outlet: string;
  expectedOn: string | null;
  note: string;
  by: string;
  at: number;
  /** As ordered. */
  total: string;
  lines: { id: string; stockItemId: string; name: string; unit: StockUnit; qty: number; received: number; unitPrice: string }[];
  receipts: { id: string; at: number; invoiceNumber: string; total: string; by: string }[];
}

export interface PurchaseInput {
  supplierId: string;
  outletId: string;
  expectedOn?: string;
  note: string;
  lines: { stockItemId: string; qty: number; unitPrice: number }[];
  /** The goods are already here. */
  received?: boolean;
  invoiceNumber?: string;
}

interface Range {
  from: string;
  to: string;
  outletId?: string;
}

const base = (propertyId: string) => `/properties/${propertyId}/pos`;
const query = (values: object) => new URLSearchParams(Object.entries(values).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => [key, String(value)]));
/** The same key again records nothing more. */
const once = (key: string) => ({ 'Idempotency-Key': key });

/** The inventory of the point of sale. */
export const posStockApi = {
  items: (propertyId: string) => request<StockItem[]>(`${base(propertyId)}/stock/items`),
  addItem: (propertyId: string, body: StockItemInput) => request<StockItem>(`${base(propertyId)}/stock/items`, body),
  updateItem: (propertyId: string, id: string, body: StockItemInput) => request<StockItem>(`${base(propertyId)}/stock/items/${id}`, body, 'PATCH'),
  setReorder: (propertyId: string, id: string, outletId: string, reorderLevel: number) =>
    request<StockItem>(`${base(propertyId)}/stock/items/${id}/outlets/${outletId}`, { reorderLevel }, 'PUT'),
  waste: (propertyId: string, key: string, body: { outletId: string; stockItemId: string; qty: number; reason: string }) =>
    request<void>(`${base(propertyId)}/stock/waste`, body, 'POST', once(key)),
  transfer: (propertyId: string, key: string, body: { fromOutletId: string; toOutletId: string; stockItemId: string; qty: number }) =>
    request<void>(`${base(propertyId)}/stock/transfers`, body, 'POST', once(key)),
  counts: (propertyId: string) => request<StockCount[]>(`${base(propertyId)}/stock/counts`),
  count: (propertyId: string, key: string, body: { outletId: string; note: string; lines: { stockItemId: string; counted: number }[] }) =>
    request<StockCount>(`${base(propertyId)}/stock/counts`, body, 'POST', once(key)),
  movements: (propertyId: string, filter: Range & { kind?: StockMoveKind; page?: number }) =>
    request<{ rows: StockMovement[]; more: boolean }>(`${base(propertyId)}/stock/movements?${query(filter)}`),
  summary: (propertyId: string, filter: Range) => request<StockSummary>(`${base(propertyId)}/stock/summary?${query(filter)}`),
  suppliers: (propertyId: string) => request<Supplier[]>(`${base(propertyId)}/suppliers`),
  addSupplier: (propertyId: string, body: SupplierInput) => request<Supplier>(`${base(propertyId)}/suppliers`, body),
  updateSupplier: (propertyId: string, id: string, body: SupplierInput) => request<Supplier>(`${base(propertyId)}/suppliers/${id}`, body, 'PATCH'),
  purchases: (propertyId: string) => request<Purchase[]>(`${base(propertyId)}/purchases`),
  order: (propertyId: string, key: string, body: PurchaseInput) => request<Purchase>(`${base(propertyId)}/purchases`, body, 'POST', once(key)),
  receive: (propertyId: string, id: string, key: string, body: { invoiceNumber: string; lines: { lineId: string; qty: number; unitPrice: number }[] }) =>
    request<Purchase>(`${base(propertyId)}/purchases/${id}/receipts`, body, 'POST', once(key)),
  closePurchase: (propertyId: string, id: string) => request<Purchase>(`${base(propertyId)}/purchases/${id}/close`, {}),
};
