/** The POS's types and sums. */

export const TAX_CATEGORIES = [
  { id: 'gst5', label: 'GST 5%', rate: 5 },
  { id: 'gst18', label: 'GST 18%', rate: 18 },
  { id: 'none', label: 'No tax', rate: 0 },
] as const;

export type TaxId = (typeof TAX_CATEGORIES)[number]['id'];

export const taxIdOf = (rate: number): TaxId => TAX_CATEGORIES.find((category) => category.rate === rate)?.id ?? 'none';

export const taxOf = (id: TaxId) => TAX_CATEGORIES.find((category) => category.id === id)!;

/** The most a cashier may take off without a manager. */
export const DISCOUNT_LIMIT = 10;

export interface Named {
  id: string;
  name: string;
}

export interface Printer extends Named {
  stationId: string;
}

export interface MenuItem extends Named {
  /** Short code the waiter types. */
  code: number;
  category: string;
  price: number;
  tax: TaxId;
  stationId: string;
  available: boolean;
  /** By outlet, how many more its stock allows; outlets that do not keep its ingredients are not listed. */
  left: Record<string, number>;
}

/** Whether an outlet can sell one more: it is switched on, and its ingredients have not run out there. */
export const onSale = (item: MenuItem, outletId: string): boolean => item.available && item.left[outletId] !== 0;

export interface OrderLine {
  key: string;
  itemId: string;
  name: string;
  price: number;
  tax: TaxId;
  stationId: string;
  qty: number;
  /** How many of them the kitchen already has. */
  sent: number;
  note: string;
}

/** 'Order' names the ones left from when the POS took other kinds; none can be started now. */
export type OrderType = 'Dine In' | 'Delivery' | 'Room' | 'Order';

export interface PosTable extends Named {
  outletId: string;
  seats: number;
  /** The main table this one is merged with, which holds the order. */
  joinedTo?: string | null;
  /** The tables merged with this one. */
  joined?: { id: string; name: string; seats: number }[];
  lines: OrderLine[];
  /** When the running order was opened; absent on a free table. */
  openedAt?: number;
  billAsked: boolean;
  /** Percent off the bill. */
  discount: number;
  discountReason?: string;
  /** Absent means dine in. */
  orderType?: OrderType;
  customer?: string;
  phone?: string;
  guests?: number;
  waiter?: string;
  /** For the whole order; each line also has its own. */
  note?: string;
  /** For a room order: the stay it is billed to, and "Room 101". */
  reservationId?: string;
  room?: string;
  /** A delivery or room order: it has no table. */
  takeaway?: boolean;
}

/** "T1 + T2" for merged tables. */
export const placeOf = (table: PosTable): string => [table.name, ...(table.joined ?? []).map(({ name }) => name)].join(' + ');

export const seatsOf = (table: PosTable): number => (table.joined ?? []).reduce((sum, { seats }) => sum + seats, table.seats);

/** How an order is named on screen. */
export const titleOf = (table: PosTable): string => (table.takeaway ? table.name : `Table ${placeOf(table)}`);

export type TicketStatus = 'new' | 'preparing' | 'ready';

export interface KitchenTicket {
  id: string;
  table: string;
  stationId: string;
  items: { itemId: string; name: string; qty: number; note: string }[];
  status: TicketStatus;
  note?: string;
  /** When it reached the kitchen. */
  at: number;
}

export type PayMethod = 'Cash' | 'Card' | 'UPI' | 'Room';

export interface Payment {
  method: PayMethod;
  amount: number;
  /** Room and guest, and the stay to charge, for a room charge. */
  room?: string;
  reservationId?: string;
}

export interface SaleItem {
  name: string;
  qty: number;
  price: number;
  tax: TaxId;
}

export interface Sale {
  id: string;
  number: number | string;
  outletId: string;
  table: string;
  items: SaleItem[];
  discount: number;
  payments: Payment[];
  refunded: boolean;
}

export interface Shift {
  id: string;
  outletId: string;
  outlet: string;
  openedAt: string;
  openedBy: string;
  float: number;
  sales: { cash: number; card: number; upi: number; room: number };
  movements: { id: string; kind: 'PAID_IN' | 'PAID_OUT' | 'DROP'; amount: number; reason: string; by: string }[];
  /** These three only once it is closed. */
  closedAt?: string;
  closedOn?: string;
  handover?: { amount: number; entry: string };
  expected?: number;
  counted?: number;
}

export interface Approval {
  id: string;
  action: 'VOID' | 'DISCOUNT' | 'REFUND';
  status: 'waiting' | 'approved' | 'refused';
  orderId: string;
  lineId: string | null;
  label: string;
  reason: string;
  by: string;
  decidedBy: string | null;
}

export interface Bill {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  taxes: { id: TaxId; label: string; taxable: number; tax: number }[];
}

const paise = (value: number) => Math.round(value * 100);

/**
 * Menu prices are before tax. The server's rule, so the screen shows what will be charged: the discount comes off each
 * line first and tax is rounded half up per line on what is left.
 */
export function billOf(lines: { price: number; qty: number; tax: TaxId }[], discountPercent = 0): Bill {
  const rows = lines.map((line) => {
    const gross = paise(line.price) * line.qty;
    const discount = Math.round((gross * discountPercent) / 100);
    const taxable = gross - discount;
    return { id: line.tax, gross, discount, taxable, tax: Math.round((taxable * taxOf(line.tax).rate) / 100) };
  });
  const add = (list: typeof rows, key: 'gross' | 'discount' | 'taxable' | 'tax') => list.reduce((sum, row) => sum + row[key], 0);
  const taxes = TAX_CATEGORIES.map((category) => {
    const own = rows.filter((row) => row.id === category.id);
    return { id: category.id, label: category.label, taxable: add(own, 'taxable') / 100, tax: add(own, 'tax') / 100 };
  }).filter((row) => row.taxable > 0);
  const [subtotal, discount, tax] = [add(rows, 'gross'), add(rows, 'discount'), add(rows, 'tax')];
  return { subtotal: subtotal / 100, discount: discount / 100, tax: tax / 100, total: (subtotal - discount + tax) / 100, taxes };
}

export const saleTotal = (sale: Sale): number => billOf(sale.items, sale.discount).total;

export const clock = (at?: number): string => new Date(at ?? Date.now()).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

export const minutesSince = (at: number): number => Math.max(0, Math.floor((Date.now() - at) / 60_000));

export const newId = (): string => crypto.randomUUID();

export const lineFor = (item: MenuItem, qty: number, sent = 0): OrderLine => ({
  key: newId(),
  itemId: item.id,
  name: item.name,
  price: item.price,
  tax: item.tax,
  stationId: item.stationId,
  qty,
  sent,
  note: '',
});
