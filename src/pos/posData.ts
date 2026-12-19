/** Sample data and the POS's own sums. The server has no POS yet: everything lives only while the app is open. */

export const TAX_CATEGORIES = [
  { id: 'gst5', label: 'GST 5%', rate: 5 },
  { id: 'gst18', label: 'GST 18%', rate: 18 },
  { id: 'none', label: 'No tax', rate: 0 },
] as const;

export type TaxId = (typeof TAX_CATEGORIES)[number]['id'];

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
  category: string;
  price: number;
  tax: TaxId;
  stationId: string;
  available: boolean;
}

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

export type OrderType = 'Dine In' | 'Delivery' | 'Pick Up';

export interface PosTable extends Named {
  outletId: string;
  seats: number;
  lines: OrderLine[];
  /** When the running order was opened; absent on a free table. */
  openedAt?: number;
  billAsked: boolean;
  /** Percent off the bill. */
  discount: number;
  /** Absent means dine in. */
  orderType?: OrderType;
  customer?: string;
  phone?: string;
  guests?: number;
  waiter?: string;
  /** For the whole order; each line also has its own. */
  note?: string;
}

export type TicketStatus = 'new' | 'preparing' | 'ready';

export interface KitchenTicket {
  id: string;
  table: string;
  stationId: string;
  items: { name: string; qty: number; note: string }[];
  status: TicketStatus;
  note?: string;
  /** When it reached the kitchen. */
  at: number;
}

export type PayMethod = 'Cash' | 'Card' | 'UPI' | 'Room';

export interface Payment {
  method: PayMethod;
  amount: number;
  /** Room number, for a room charge. */
  room?: string;
}

export interface SaleItem {
  name: string;
  qty: number;
  price: number;
  tax: TaxId;
}

export interface Sale {
  id: string;
  number: number;
  outletId: string;
  table: string;
  items: SaleItem[];
  discount: number;
  payments: Payment[];
  refunded: boolean;
}

export interface Shift {
  openedAt: string;
  openedBy: string;
  float: number;
}

export interface ClosedShift extends Shift {
  closedAt: string;
  expected: number;
  counted: number;
}

export type ApprovalRequest =
  | { kind: 'void'; tableId: string; lineKey: string }
  | { kind: 'discount'; tableId: string; percent: number }
  | { kind: 'refund'; saleId: string };

export type Approval = ApprovalRequest & { id: string; label: string; by: string; status: 'waiting' | 'approved' | 'refused' };

export interface Bill {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  taxes: { id: TaxId; label: string; taxable: number; tax: number }[];
}

const money = (value: number) => Math.round(value * 100) / 100;

/** Menu prices are before tax; the discount comes off first and tax is charged on what is left. */
export function billOf(lines: { price: number; qty: number; tax: TaxId }[], discountPercent = 0): Bill {
  const keep = 1 - discountPercent / 100;
  const subtotal = money(lines.reduce((sum, line) => sum + line.price * line.qty, 0));
  const taxes = TAX_CATEGORIES.map((category) => {
    const taxable = money(lines.filter((line) => line.tax === category.id).reduce((sum, line) => sum + line.price * line.qty, 0) * keep);
    return { id: category.id, label: category.label, taxable, tax: money((taxable * category.rate) / 100) };
  }).filter((row) => row.taxable > 0);
  const discount = money(subtotal - subtotal * keep);
  const tax = money(taxes.reduce((sum, row) => sum + row.tax, 0));
  return { subtotal, discount, tax, total: money(subtotal - discount + tax), taxes };
}

export const saleTotal = (sale: Sale): number => billOf(sale.items, sale.discount).total;

export const clock = (): string => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

export const minutesSince = (at: number): number => Math.max(0, Math.floor((Date.now() - at) / 60_000));

export const newId = (): string => crypto.randomUUID();

export const SAMPLE_OUTLETS: Named[] = [
  { id: 'o1', name: 'Restaurant' },
  { id: 'o2', name: 'Bar' },
];

export const SAMPLE_STATIONS: Named[] = [
  { id: 's1', name: 'Main kitchen' },
  { id: 's2', name: 'Bar counter' },
];

export const SAMPLE_PRINTERS: Printer[] = [
  { id: 'p1', name: 'Kitchen printer', stationId: 's1' },
  { id: 'p2', name: 'Bar printer', stationId: 's2' },
];

const dish = (id: string, category: string, name: string, price: number, stationId = 's1', tax: TaxId = 'gst5'): MenuItem => ({ id, category, name, price, tax, stationId, available: true });

export const SAMPLE_MENU: MenuItem[] = [
  dish('m1', 'Starters', 'Paneer Tikka', 320),
  dish('m2', 'Starters', 'Chicken 65', 360),
  dish('m3', 'Starters', 'Veg Spring Roll', 260),
  dish('m4', 'Main course', 'Butter Chicken', 440),
  dish('m5', 'Main course', 'Dal Makhani', 290),
  dish('m6', 'Main course', 'Veg Biryani', 310),
  dish('m7', 'Breads & rice', 'Butter Naan', 60),
  dish('m8', 'Breads & rice', 'Jeera Rice', 180),
  dish('m9', 'Beverages', 'Fresh Lime Soda', 120, 's2', 'gst18'),
  dish('m10', 'Beverages', 'Filter Coffee', 90, 's2'),
  dish('m11', 'Desserts', 'Gulab Jamun', 140),
  dish('m12', 'Desserts', 'Ice Cream', 160),
];

const found = (id: string) => SAMPLE_MENU.find((item) => item.id === id)!;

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

const served = (id: string, qty: number) => lineFor(found(id), qty, qty);

export const SAMPLE_TABLES: PosTable[] = [
  ...Array.from({ length: 12 }, (_, index) => ({
    id: `t${index + 1}`,
    name: `T${index + 1}`,
    outletId: 'o1',
    seats: index % 3 === 0 ? 6 : index % 2 === 0 ? 4 : 2,
    lines: index === 1 ? [served('m4', 1), served('m7', 4)] : index === 4 ? [served('m1', 2), served('m9', 3)] : [],
    billAsked: index === 4,
    discount: 0,
    openedAt: index === 1 || index === 4 ? Date.now() - (index === 1 ? 24 : 8) * 60_000 : undefined,
  })),
  ...Array.from({ length: 4 }, (_, index) => ({ id: `b${index + 1}`, name: `B${index + 1}`, outletId: 'o2', seats: 4, lines: [], billAsked: false, discount: 0 })),
];

export const SAMPLE_TICKETS: KitchenTicket[] = [
  { id: 'k1', table: 'T2', stationId: 's1', items: [{ name: 'Butter Chicken', qty: 1, note: 'Less spicy' }, { name: 'Butter Naan', qty: 4, note: '' }], status: 'preparing', at: Date.now() - 14 * 60_000 },
  { id: 'k2', table: 'T5', stationId: 's1', items: [{ name: 'Paneer Tikka', qty: 2, note: '' }], status: 'new', at: Date.now() - 3 * 60_000 },
];

const sold = (id: string, qty: number): SaleItem => {
  const item = found(id);
  return { name: item.name, qty, price: item.price, tax: item.tax };
};

const paid = (number: number, table: string, method: PayMethod, items: SaleItem[]): Sale => ({
  id: `sale${number}`,
  number,
  outletId: 'o1',
  table,
  items,
  discount: 0,
  payments: [{ method, amount: billOf(items).total, ...(method === 'Room' ? { room: '204' } : {}) }],
  refunded: false,
});

export const SAMPLE_SALES: Sale[] = [
  paid(1, 'T3', 'Card', [sold('m6', 2), sold('m9', 3)]),
  paid(2, 'T8', 'Cash', [sold('m5', 1), sold('m7', 3), sold('m11', 2)]),
  paid(3, 'T1', 'Room', [sold('m4', 2), sold('m8', 2), sold('m12', 2)]),
];
