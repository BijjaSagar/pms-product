import { todayIso } from '../../../shared/utils/date';

export type DateRangeId = 'today' | 'yesterday' | '7d' | 'month';
export type OutletId = 'all' | 'dining' | 'bar' | 'room-service';
export type PayMethod = 'UPI' | 'Card' | 'Room Charge' | 'Cash';
export type OrderChannel = 'Dine-in' | 'Room Service' | 'Takeaway' | 'Bar';
export type BillStatus = 'Settled' | 'Refunded';
export type KotStatus = 'new' | 'preparing' | 'ready';

export interface HourlyPoint {
  hour: string;
  revenue: number;
  orders: number;
}

export interface OutletMetric {
  id: Exclude<OutletId, 'all'>;
  name: string;
  openTables: number;
  totalTables: number;
  runningValue: number;
  settledSales: number;
  orders: number;
  target: number;
}

export interface LiveTable {
  id: string;
  name: string;
  outletId: Exclude<OutletId, 'all'>;
  outletName: string;
  covers: number;
  duration: string;
  amount: number;
  state: 'Dining' | 'Cooking' | 'Bill Printed';
}

export interface TopItemRow {
  code: string;
  name: string;
  category: string;
  outletId: Exclude<OutletId, 'all'>;
  qty: number;
  revenue: number;
  sharePct: number;
  deltaPct: number;
}

export interface CategoryRow {
  category: string;
  outletId: Exclude<OutletId, 'all'>;
  itemsSold: number;
  netSales: number;
  tax: number;
  sharePct: number;
}

export interface KotTicket {
  id: string;
  kotNo: string;
  outletId: Exclude<OutletId, 'all'>;
  station: string;
  table: string;
  elapsed: string;
  status: KotStatus;
  items: string;
  note?: string;
}

export interface BillRecord {
  id: string;
  billNo: string;
  time: string;
  outletId: Exclude<OutletId, 'all'>;
  outletName: string;
  channel: OrderChannel;
  tableOrRoom: string;
  itemsCount: number;
  itemsSummary: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  payment: PayMethod;
  status: BillStatus;
}

export const DATE_RANGES: { id: DateRangeId; label: string; compareLabel: string; scale: number }[] = [
  { id: 'today', label: 'Today', compareLabel: 'vs yesterday', scale: 1 },
  { id: 'yesterday', label: 'Yesterday', compareLabel: 'vs prior day', scale: 0.92 },
  { id: '7d', label: 'Last 7 Days', compareLabel: 'vs prev 7d', scale: 6.4 },
  { id: 'month', label: 'This Month', compareLabel: 'vs last month', scale: 26.8 },
];

export const OUTLETS: { id: OutletId; label: string }[] = [
  { id: 'all', label: 'All Outlets' },
  { id: 'dining', label: 'All-Day Dining' },
  { id: 'bar', label: 'Lounge Bar' },
  { id: 'room-service', label: 'Room Service' },
];

export const BASE_HOURLY: Record<OutletId, HourlyPoint[]> = {
  all: [
    { hour: '09:00', revenue: 3240, orders: 6 },
    { hour: '10:00', revenue: 4180, orders: 8 },
    { hour: '11:00', revenue: 2860, orders: 5 },
    { hour: '12:00', revenue: 6420, orders: 10 },
    { hour: '13:00', revenue: 11240, orders: 16 },
    { hour: '14:00', revenue: 8950, orders: 13 },
    { hour: '15:00', revenue: 3120, orders: 5 },
    { hour: '16:00', revenue: 2640, orders: 5 },
    { hour: '17:00', revenue: 3890, orders: 7 },
    { hour: '18:00', revenue: 5420, orders: 9 },
    { hour: '19:00', revenue: 9840, orders: 14 },
    { hour: '20:00', revenue: 14680, orders: 19 },
    { hour: '21:00', revenue: 12910, orders: 17 },
    { hour: '22:00', revenue: 6750, orders: 9 },
  ],
  dining: [
    { hour: '09:00', revenue: 2400, orders: 4 },
    { hour: '10:00', revenue: 3100, orders: 6 },
    { hour: '11:00', revenue: 1900, orders: 3 },
    { hour: '12:00', revenue: 4600, orders: 7 },
    { hour: '13:00', revenue: 8400, orders: 11 },
    { hour: '14:00', revenue: 6600, orders: 9 },
    { hour: '15:00', revenue: 2100, orders: 3 },
    { hour: '16:00', revenue: 1640, orders: 3 },
    { hour: '17:00', revenue: 2290, orders: 4 },
    { hour: '18:00', revenue: 3120, orders: 5 },
    { hour: '19:00', revenue: 5940, orders: 8 },
    { hour: '20:00', revenue: 9480, orders: 12 },
    { hour: '21:00', revenue: 8110, orders: 10 },
    { hour: '22:00', revenue: 3850, orders: 5 },
  ],
  bar: [
    { hour: '09:00', revenue: 0, orders: 0 },
    { hour: '10:00', revenue: 0, orders: 0 },
    { hour: '11:00', revenue: 360, orders: 1 },
    { hour: '12:00', revenue: 920, orders: 2 },
    { hour: '13:00', revenue: 1440, orders: 3 },
    { hour: '14:00', revenue: 1250, orders: 2 },
    { hour: '15:00', revenue: 420, orders: 1 },
    { hour: '16:00', revenue: 500, orders: 1 },
    { hour: '17:00', revenue: 980, orders: 2 },
    { hour: '18:00', revenue: 1620, orders: 3 },
    { hour: '19:00', revenue: 2680, orders: 4 },
    { hour: '20:00', revenue: 3640, orders: 5 },
    { hour: '21:00', revenue: 3420, orders: 5 },
    { hour: '22:00', revenue: 2100, orders: 3 },
  ],
  'room-service': [
    { hour: '09:00', revenue: 840, orders: 2 },
    { hour: '10:00', revenue: 1080, orders: 2 },
    { hour: '11:00', revenue: 600, orders: 1 },
    { hour: '12:00', revenue: 900, orders: 1 },
    { hour: '13:00', revenue: 1400, orders: 2 },
    { hour: '14:00', revenue: 1100, orders: 2 },
    { hour: '15:00', revenue: 600, orders: 1 },
    { hour: '16:00', revenue: 500, orders: 1 },
    { hour: '17:00', revenue: 620, orders: 1 },
    { hour: '18:00', revenue: 680, orders: 1 },
    { hour: '19:00', revenue: 1220, orders: 2 },
    { hour: '20:00', revenue: 1560, orders: 2 },
    { hour: '21:00', revenue: 1380, orders: 2 },
    { hour: '22:00', revenue: 800, orders: 1 },
  ],
};

export const OUTLET_METRICS: OutletMetric[] = [
  { id: 'dining', name: 'All-Day Dining', openTables: 6, totalTables: 14, runningValue: 7420, settledSales: 63530, orders: 90, target: 75000 },
  { id: 'bar', name: 'Lounge Bar', openTables: 3, totalTables: 8, runningValue: 3180, settledSales: 19330, orders: 32, target: 24000 },
  { id: 'room-service', name: 'Room Service', openTables: 2, totalTables: 6, runningValue: 1940, settledSales: 13280, orders: 21, target: 16000 },
];

export const LIVE_TABLES: LiveTable[] = [
  { id: 't1', name: 'T-02', outletId: 'dining', outletName: 'All-Day Dining', covers: 4, duration: '38m', amount: 1840, state: 'Bill Printed' },
  { id: 't2', name: 'T-05', outletId: 'dining', outletName: 'All-Day Dining', covers: 2, duration: '21m', amount: 1120, state: 'Cooking' },
  { id: 't3', name: 'T-08', outletId: 'dining', outletName: 'All-Day Dining', covers: 6, duration: '52m', amount: 3420, state: 'Dining' },
  { id: 't4', name: 'B-02', outletId: 'bar', outletName: 'Lounge Bar', covers: 3, duration: '44m', amount: 1960, state: 'Bill Printed' },
  { id: 't5', name: 'B-04', outletId: 'bar', outletName: 'Lounge Bar', covers: 2, duration: '15m', amount: 1220, state: 'Dining' },
  { id: 't6', name: 'Rm 204', outletId: 'room-service', outletName: 'Room Service', covers: 2, duration: '18m', amount: 1180, state: 'Cooking' },
];

export const TOP_ITEMS: TopItemRow[] = [
  { code: 'MC-01', name: 'Butter Chicken', category: 'Main Course', outletId: 'dining', qty: 34, revenue: 14960, sharePct: 24, deltaPct: 14.2 },
  { code: 'ST-01', name: 'Paneer Tikka Platter', category: 'Starters', outletId: 'dining', qty: 29, revenue: 9280, sharePct: 16, deltaPct: 9.8 },
  { code: 'MC-03', name: 'Hyderabadi Veg Biryani', category: 'Main Course', outletId: 'dining', qty: 26, revenue: 8060, sharePct: 14, deltaPct: 6.4 },
  { code: 'BV-04', name: 'Signature Craft Mocktail', category: 'Beverages', outletId: 'bar', qty: 38, revenue: 7980, sharePct: 13, deltaPct: 18.5 },
  { code: 'BR-01', name: 'Garlic Butter Naan', category: 'Breads & Rice', outletId: 'dining', qty: 92, revenue: 6440, sharePct: 11, deltaPct: 4.1 },
  { code: 'RS-02', name: 'Club Sandwich & Fries', category: 'All-Day', outletId: 'room-service', qty: 19, revenue: 5510, sharePct: 9, deltaPct: -2.3 },
];

export const CATEGORY_SUMMARY: CategoryRow[] = [
  { category: 'Main Course', outletId: 'dining', itemsSold: 84, netSales: 31420, tax: 1571, sharePct: 38 },
  { category: 'Starters & Grills', outletId: 'dining', itemsSold: 62, netSales: 18940, tax: 947, sharePct: 23 },
  { category: 'Beverages & Bar', outletId: 'bar', itemsSold: 76, netSales: 16480, tax: 2966, sharePct: 20 },
  { category: 'Breads & Rice', outletId: 'dining', itemsSold: 138, netSales: 9640, tax: 482, sharePct: 12 },
  { category: 'Room Service Specials', outletId: 'room-service', itemsSold: 31, netSales: 6820, tax: 341, sharePct: 7 },
];

export const INITIAL_KOTS: KotTicket[] = [
  { id: 'k1', kotNo: 'KOT-418', outletId: 'dining', station: 'Tandoor', table: 'T-05', elapsed: '4m', status: 'new', items: '2 × Paneer Tikka, 4 × Garlic Naan', note: 'Less spicy' },
  { id: 'k2', kotNo: 'KOT-417', outletId: 'room-service', station: 'Main Kitchen', table: 'Rm 204', elapsed: '9m', status: 'preparing', items: '2 × Club Sandwich, 2 × Filter Coffee', note: 'No onion' },
  { id: 'k3', kotNo: 'KOT-416', outletId: 'dining', station: 'Main Kitchen', table: 'T-08', elapsed: '13m', status: 'preparing', items: '2 × Butter Chicken, 1 × Dal Makhani, 2 × Jeera Rice' },
  { id: 'k4', kotNo: 'KOT-415', outletId: 'bar', station: 'Bar Counter', table: 'B-02', elapsed: '6m', status: 'ready', items: '3 × Craft Mocktail, 1 × Crispy Corn' },
];

export const BILL_REGISTER: BillRecord[] = [
  { id: 'b1', billNo: 'INV-2048', time: '20:42', outletId: 'dining', outletName: 'All-Day Dining', channel: 'Dine-in', tableOrRoom: 'T-01', itemsCount: 6, itemsSummary: '2 × Butter Chicken, 2 × Jeera Rice, 2 × Gulab Jamun', subtotal: 1520, tax: 76, discount: 0, total: 1596, payment: 'Room Charge', status: 'Settled' },
  { id: 'b2', billNo: 'INV-2047', time: '20:28', outletId: 'bar', outletName: 'Lounge Bar', channel: 'Bar', tableOrRoom: 'B-01', itemsCount: 5, itemsSummary: '3 × Craft Mocktail, 2 × Loaded Nachos', subtotal: 1380, tax: 248, discount: 100, total: 1528, payment: 'Card', status: 'Settled' },
  { id: 'b3', billNo: 'INV-2046', time: '20:11', outletId: 'dining', outletName: 'All-Day Dining', channel: 'Dine-in', tableOrRoom: 'T-04', itemsCount: 8, itemsSummary: '2 × Paneer Tikka, 1 × Dal Makhani, 5 × Butter Naan', subtotal: 1230, tax: 62, discount: 0, total: 1292, payment: 'UPI', status: 'Settled' },
  { id: 'b4', billNo: 'INV-2045', time: '19:54', outletId: 'room-service', outletName: 'Room Service', channel: 'Room Service', tableOrRoom: 'Rm 108', itemsCount: 4, itemsSummary: '2 × Club Sandwich, 2 × Fresh Lime Soda', subtotal: 820, tax: 64, discount: 0, total: 884, payment: 'Room Charge', status: 'Settled' },
  { id: 'b5', billNo: 'INV-2044', time: '19:36', outletId: 'dining', outletName: 'All-Day Dining', channel: 'Takeaway', tableOrRoom: 'Walk-in', itemsCount: 3, itemsSummary: '2 × Veg Biryani, 1 × Raita', subtotal: 720, tax: 36, discount: 72, total: 684, payment: 'UPI', status: 'Settled' },
  { id: 'b6', billNo: 'INV-2043', time: '19:15', outletId: 'dining', outletName: 'All-Day Dining', channel: 'Dine-in', tableOrRoom: 'T-09', itemsCount: 5, itemsSummary: '1 × Chicken 65, 2 × Butter Chicken, 2 × Naan', subtotal: 1360, tax: 68, discount: 0, total: 1428, payment: 'Cash', status: 'Settled' },
  { id: 'b7', billNo: 'INV-2042', time: '18:50', outletId: 'bar', outletName: 'Lounge Bar', channel: 'Bar', tableOrRoom: 'B-03', itemsCount: 2, itemsSummary: '2 × Espresso Tonic', subtotal: 420, tax: 76, discount: 0, total: 496, payment: 'Card', status: 'Refunded' },
];

export function exportBillsCsv(bills: BillRecord[]): void {
  const head = ['Bill No', 'Time', 'Outlet', 'Channel', 'Table/Room', 'Items', 'Subtotal', 'Discount', 'Tax', 'Total', 'Payment', 'Status'];
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [
    head.map(esc).join(','),
    ...bills.map((b) =>
      [b.billNo, b.time, b.outletName, b.channel, b.tableOrRoom, b.itemsSummary, b.subtotal, b.discount, b.tax, b.total, b.payment, b.status]
        .map(esc)
        .join(','),
    ),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pos-summary-${todayIso()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
