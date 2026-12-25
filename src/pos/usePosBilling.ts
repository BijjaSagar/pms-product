import { useCallback, useEffect, useRef, useState } from 'react';
import { posApi, type CashKind, type PosApproval, type PosBillRow, type PosDay, type PosShiftRow } from '../shared/services/posApi';
import { toast } from '../shared/utils/toast';
import { clock, newId, taxIdOf, type Approval, type Sale, type Shift } from './posData';
import { showDateTime, showDay } from '../shared/utils/date';

const REFRESH_MS = 5_000;

const STATUS = { WAITING: 'waiting', APPROVED: 'approved', REFUSED: 'refused' } as const;
const METHOD = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', ROOM: 'Room' } as const;
const TYPE = { DINE_IN: 'Dine In', DELIVERY: 'Delivery', ROOM: 'Room', PICK_UP: 'Order' } as const;

export const saleOf = (row: PosBillRow): Sale => ({
  id: row.id,
  number: row.number,
  outletId: row.outletId,
  table: row.table ?? `${TYPE[row.orderType]} #${row.orderNumber}`,
  items: row.lines.map((line) => ({ name: line.name, qty: line.qty, price: Number(line.price), tax: taxIdOf(line.taxRate) })),
  discount: row.discountPercent,
  payments: row.payments.map((payment) => ({
    method: METHOD[payment.tender],
    amount: Number(payment.amount),
    ...(payment.tender === 'ROOM' ? { room: [row.room && `Room ${row.room}`, row.guest].filter(Boolean).join(' · ') } : {}),
  })),
  refunded: row.refund !== null,
});

const shiftOf = (row: PosShiftRow): Shift => ({
  id: row.id,
  outletId: row.outletId,
  outlet: row.outlet,
  openedBy: row.openedBy,
  openedAt: showDay(row.openedAt) === showDay(Date.now()) ? clock(row.openedAt) : showDateTime(row.openedAt),
  float: Number(row.openingFloat),
  sales: { cash: Number(row.sales.cash), card: Number(row.sales.card), upi: Number(row.sales.upi), room: Number(row.sales.room) },
  movements: row.movements.map((entry) => ({ ...entry, amount: Number(entry.amount) })),
  ...(row.open ? {} : { closedAt: clock(row.closedAt ?? undefined),
        closedOn: showDay(row.closedAt ?? Date.now()),
        handover: row.handover ? { amount: Number(row.handover.amount), entry: row.handover.entry } : undefined,
        counted: Number(row.counted), expected: Number(row.expected) }),
});

/** Today's bills and the shifts, from the server. */
export function usePosBilling(propertyId: string, canRead: boolean, canApprove: boolean) {
  const [sales, setSales] = useState<Sale[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [approvers, setApprovers] = useState<{ id: string; name: string }[]>([]);
  const [hasPin, setHasPin] = useState(false);
  const [day, setDay] = useState<PosDay | null>(null);
  const latest = useRef(0);
  const failing = useRef(false);
  /** What is being sent, so a second press does nothing. */
  const busy = useRef(new Set<string>());
  /** A cash entry keeps its key until it is stored, so asking again records it once. */
  const moveKeys = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    if (!canRead) return;
    const call = ++latest.current;
    try {
      const [bills, rows, asked, today] = await Promise.all([
        posApi.bills.today(propertyId),
        posApi.shifts.list(propertyId),
        posApi.approvals.view(propertyId),
        canApprove ? posApi.day.view(propertyId) : null,
      ]);
      if (call !== latest.current) return;
      failing.current = false;
      setSales(bills.map(saleOf));
      setShifts(rows.map(shiftOf));
      setApprovals(asked.requests.map((row) => ({ ...row, status: STATUS[row.status] })));
      setApprovers(asked.approvers);
      setHasPin(asked.hasPin);
      setDay(today);
    } catch (error) {
      if (call === latest.current && !failing.current) {
        failing.current = true;
        toast('Bills and shifts could not be loaded', { detail: (error as Error).message, tone: 'danger' });
      }
    }
  }, [canRead, canApprove, propertyId]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), REFRESH_MS);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  const once = async (name: string, work: () => Promise<unknown>): Promise<boolean> => {
    if (busy.current.has(name)) return false;
    busy.current.add(name);
    try {
      await work();
      return true;
    } catch (error) {
      toast('Not saved', { detail: (error as Error).message, tone: 'danger' });
      return false;
    } finally {
      await load();
      busy.current.delete(name);
    }
  };

  return {
    sales,
    openShifts: shifts.filter((shift) => shift.closedAt === undefined),
    closedShifts: shifts.filter((shift) => shift.closedAt !== undefined),
    load,
    approvals,
    approvers,
    hasPin,
    day,
    setPin: (pin: string) => once('pin', () => posApi.approvals.setPin(propertyId, pin)),
    ask: (orderId: string, lineId: string, reason: string) => once(`ask:${lineId}`, () => posApi.approvals.ask(propertyId, { orderId, lineId, reason })),
    decide: (approvalId: string, approve: boolean) => once(`decide:${approvalId}`, () => posApi.approvals.decide(propertyId, approvalId, approve)),
    refund: (billId: string, reason: string, approval?: PosApproval) =>
      once(`refund:${billId}`, () => posApi.bills.refund(propertyId, billId, { reason, approval })),
    closeDay: () => once('day', () => posApi.day.close(propertyId)),
    reopenDay: (reason: string) => once('day', () => posApi.day.reopen(propertyId, reason)),
    inHouse: () => posApi.bills.inHouse(propertyId),
    openShift: (outletId: string, float: number) => once(`open:${outletId}`, () => posApi.shifts.open(propertyId, outletId, float)),
    moveCash: (shiftId: string, kind: CashKind, amount: number, reason: string) => {
      const entry = JSON.stringify([shiftId, kind, amount, reason]);
      const key = moveKeys.current.get(entry) ?? newId();
      moveKeys.current.set(entry, key);
      return once(entry, async () => {
        await posApi.shifts.move(propertyId, shiftId, key, { kind, amount, reason });
        moveKeys.current.delete(entry);
      });
    },
    handover: (shiftId: string, amount: number) => once(`handover:${shiftId}`, () => posApi.shifts.handover(propertyId, shiftId, amount)),
    closeShift: (shiftId: string, counted: number) => once(`close:${shiftId}`, () => posApi.shifts.close(propertyId, shiftId, counted)),
  };
}
