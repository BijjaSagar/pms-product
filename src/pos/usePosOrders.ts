import { useCallback, useEffect, useRef, useState } from 'react';
import { posApi, type PosApproval, type PosBillRow, type PosOrderDraft, type PosOrderRow, type PosTicketRow, type Tender } from '../shared/services/posApi';
import { toast } from '../shared/utils/toast';
import {
  newId,
  taxIdOf,
  type KitchenTicket,
  type OrderType,
  type PosTable,
} from './posData';

/** An order on the floor, keyed by its table; an order without a table is keyed by what it was opened with. */
export type Running = Omit<PosTable, 'id' | 'name' | 'seats' | 'discount' | 'takeaway' | 'joinedTo' | 'joined'> & {
  discount?: number;
  atTable: boolean;
  /** Absent until the server has it. */
  orderId?: string;
  version: number;
  number?: number;
  /** Sent when the order is opened, so a repeated request opens it once. */
  idem: string;
};
type Orders = Record<string, Running>;

const REFRESH_MS = 4_000;
/** Taps and typing are gathered for this long before they are saved. */
const SAVE_AFTER_MS = 400;

const TYPE_OUT: Record<OrderType, PosOrderDraft['orderType']> = { 'Dine In': 'DINE_IN', Delivery: 'DELIVERY', Room: 'ROOM', Order: 'PICK_UP' };
const TYPE_IN: Record<PosOrderRow['orderType'], OrderType> = { DINE_IN: 'Dine In', DELIVERY: 'Delivery', ROOM: 'Room', PICK_UP: 'Order' };

const fromRow = (row: PosOrderRow): Running => ({
  atTable: row.tableId !== null,
  orderId: row.id,
  idem: row.key,
  version: row.version,
  number: row.number,
  outletId: row.outletId,
  reservationId: row.reservationId ?? undefined,
  room: row.room ?? undefined,
  orderType: TYPE_IN[row.orderType],
  billAsked: row.billAsked,
  discount: row.discountPercent,
  discountReason: row.discountReason,
  customer: row.customer,
  phone: row.phone,
  guests: row.guests ?? undefined,
  note: row.note,
  waiter: row.waiter,
  openedAt: row.openedAt,
  lines: row.lines.map((line) => ({
    key: line.id,
    itemId: line.itemId,
    name: line.name,
    price: Number(line.price),
    tax: taxIdOf(line.taxRate),
    stationId: line.stationId,
    qty: line.qty,
    sent: line.sent ? line.qty : 0,
    note: line.note,
  })),
});

const keyOf = (row: PosOrderRow): string => row.tableId ?? row.key;

/** The part of an order that saving writes: its details and what the kitchen does not have yet. */
const draftOf = (order: Running): PosOrderDraft => ({
  orderType: TYPE_OUT[order.orderType ?? 'Dine In'],
  billAsked: order.billAsked,
  customer: order.customer || undefined,
  phone: order.phone || undefined,
  guests: order.guests,
  note: order.note || undefined,
  lines: order.lines.filter((line) => line.sent === 0).map((line) => ({ id: line.key, itemId: line.itemId, qty: line.qty, note: line.note })),
});

export const blankOrder = (outletId: string, atTable: boolean, orderType: OrderType): Running => ({
  atTable,
  outletId,
  orderType,
  lines: [],
  billAsked: false,
  version: 0,
  idem: newId(),
});

const ticketOf = (row: PosTicketRow): KitchenTicket => ({
  id: row.id,
  table: row.table ?? `${TYPE_IN[row.orderType]} #${row.orderNumber}`,
  stationId: row.stationId,
  items: row.items,
  status: row.status === 'NEW' ? 'new' : row.status === 'PREPARING' ? 'preparing' : 'ready',
  note: row.note,
  at: row.at,
});

/**
 * Running orders and kitchen tickets. They are saved on the server and asked for again every few seconds,
 * so what one device sends shows on the others. Changes to one order go to the server one after another.
 */
export function usePosOrders(propertyId: string, can: { read: boolean; take: boolean; kitchen: boolean }) {
  const [initial] = useState<Orders>(() => ({}));
  const [orders, setOrders] = useState(initial);
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loaded, setLoaded] = useState(false);
  const current = useRef(initial);
  /** Orders with changes the server does not have yet. */
  const dirty = useRef(new Set<string>());
  const timers = useRef(new Map<string, number>());
  const chains = useRef(new Map<string, Promise<unknown>>());
  const busy = useRef(0);
  /** Goes up with every write, so an answer asked for before it is thrown away. */
  const writes = useRef(0);
  const failing = useRef(false);
  /** A payment keeps its key until it is stored, so asking again records it once. */
  const payKeys = useRef(new Map<string, string>());

  const apply = useCallback((change: (all: Orders) => Orders) => {
    current.current = change(current.current);
    setOrders(current.current);
  }, []);
  const set = (key: string, order: Running) => apply((all) => ({ ...all, [key]: order }));
  const drop = (key: string) => apply((all) => Object.fromEntries(Object.entries(all).filter(([other]) => other !== key)));

  const refresh = useCallback(async () => {
    const before = writes.current;
    try {
      const [rows, kots] = await Promise.all([
        can.read ? posApi.orders.open(propertyId) : [],
        can.kitchen || can.read ? posApi.tickets.open(propertyId) : [],
      ]);
      failing.current = false;
      if (before !== writes.current || busy.current > 0 || dirty.current.size > 0) return;
      apply((all) => {
        const next: Orders = {};
        // What was typed for an order not yet opened stays on this device.
        for (const [key, order] of Object.entries(all)) if (!order.orderId) next[key] = order;
        for (const row of rows) {
          const mine = all[keyOf(row)];
          next[keyOf(row)] = mine?.orderId === row.id && mine.version === row.version ? mine : fromRow(row);
        }
        return next;
      });
      setTickets(kots.map(ticketOf));
      setLoaded(true);
    } catch (error) {
      if (!failing.current) {
        failing.current = true;
        toast('Orders could not be loaded', { detail: (error as Error).message, tone: 'danger' });
      }
    }
  }, [propertyId, can.read, can.kitchen, apply]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  /** Runs `work` after whatever is already going to the server for this order. Says why when refused. */
  const queue = (key: string, work: () => Promise<void>): Promise<boolean> => {
    const run = (chains.current.get(key) ?? Promise.resolve()).then(async () => {
      busy.current += 1;
      let ok = true;
      try {
        await work();
      } catch (error) {
        ok = false;
        dirty.current.delete(key);
        // Forget this device's copy, so the server's is what shows.
        drop(key);
        toast('Not saved', { detail: (error as Error).message, tone: 'danger' });
      }
      writes.current += 1;
      busy.current -= 1;
      if (!ok) await refresh();
      return ok;
    });
    chains.current.set(key, run);
    return run;
  };

  /** The server's answer, keeping whatever was added here since it was asked. */
  const adopt = (key: string, row: PosOrderRow) => {
    const mine = current.current[key];
    const theirs = fromRow(row);
    if (!mine || !dirty.current.has(key)) return set(key, theirs);
    const sent = theirs.lines.filter((line) => line.sent > 0);
    const added = mine.lines.filter((line) => line.sent === 0 && !sent.some((other) => other.key === line.key));
    const { orderId, version, number, discount, discountReason } = theirs;
    set(key, { ...mine, orderId, version, number, discount, discountReason, lines: [...sent, ...added] });
  };

  const push = async (key: string) => {
    const order = current.current[key];
    if (!order || !dirty.current.has(key)) return;
    dirty.current.delete(key);
    const draft = draftOf(order);
    if (!order.orderId && !draft.lines.length) return;
    const { order: row } = order.orderId
      ? await posApi.orders.save(propertyId, order.orderId, { ...draft, version: order.version })
      : await posApi.orders.create(propertyId, order.idem, { ...draft, outletId: order.outletId, ...(order.atTable ? { tableId: key } : {}), ...(order.reservationId ? { reservationId: order.reservationId, room: order.room?.replace(/^Room /, '') } : {}) });
    const mine = current.current[key];
    if (!mine) return;
    if (!row) {
      // Nothing was left on it, so the server removed it.
      set(key, { ...mine, orderId: undefined, version: 0, number: undefined, openedAt: undefined, idem: mine.atTable ? newId() : mine.idem });
      return;
    }
    const theirs = fromRow(row);
    // What is on the screen is what was sent, so only what the server decides is taken from it.
    set(key, {
      ...mine,
      orderId: theirs.orderId,
      version: theirs.version,
      number: theirs.number,
      openedAt: theirs.openedAt,
      waiter: theirs.waiter,
      discount: theirs.discount,
      discountReason: theirs.discountReason,
      lines: mine.lines.map((line) => {
        const stored = theirs.lines.find((other) => other.key === line.key);
        return stored ? { ...line, price: stored.price, tax: stored.tax, stationId: stored.stationId } : line;
      }),
    });
  };

  /** Saves what is waiting for this order now. */
  const flush = (key: string): Promise<boolean> => {
    clearTimeout(timers.current.get(key));
    return queue(key, () => push(key));
  };

  return {
    orders,
    tickets,
    loaded,
    flush,
    /** Puts a change on the screen at once and saves it shortly after. */
    put: (key: string, order: Running) => {
      const now = current.current[key];
      const before = now ?? blankOrder(order.outletId, order.atTable, order.atTable ? 'Dine In' : (order.orderType ?? 'Delivery'));
      const changed = JSON.stringify(draftOf(order)) !== JSON.stringify(draftOf(before));
      // What the server decided is kept, even if the screen that asked had not caught up with it.
      const { orderId, version, number, idem, discount, discountReason } = now ?? order;
      set(key, now ? { ...order, orderId, version, number, idem, discount, discountReason } : order);
      if (!can.take || !changed) return;
      writes.current += 1;
      dirty.current.add(key);
      clearTimeout(timers.current.get(key));
      timers.current.set(key, window.setTimeout(() => void queue(key, () => push(key)), SAVE_AFTER_MS));
    },
    /** Sends what the kitchen does not have; resolves to the stations that got a ticket, or null when refused. */
    send: async (key: string): Promise<string[] | null> => {
      let stations: string[] = [];
      const saved = await flush(key);
      const ok =
        saved &&
        (await queue(key, async () => {
          const orderId = current.current[key]?.orderId;
          if (!orderId) return;
          const answer = await posApi.orders.send(propertyId, orderId);
          stations = answer.stations;
          adopt(key, answer.order);
        }));
      await refresh();
      return ok ? stations : null;
    },
    /** Saves both orders, then makes them one on the server. */
    merge: async (key: string, other: string): Promise<boolean> => {
      if (!(await flush(key)) || !(await flush(other))) return false;
      const ok = await queue(key, async () => {
        await posApi.orders.merge(propertyId, key, other);
        drop(other);
      });
      await refresh();
      return ok;
    },
    /** Saves the order, then puts it on other tables; the first holds it. */
    move: async (key: string, to: string[]): Promise<boolean> => {
      if (!(await flush(key))) return false;
      const ok = await queue(key, async () => {
        await posApi.orders.move(propertyId, key, to);
        if (to[0] !== key) drop(key);
      });
      await refresh();
      return ok;
    },
    /** Takes one of a sent line off the order. */
    voidSent: async (key: string, lineKey: string, reason: string, approval?: PosApproval): Promise<boolean> => {
      if (!(await flush(key))) return false;
      const ok = await queue(key, async () => {
        const orderId = current.current[key]?.orderId;
        if (!orderId) return;
        const { order } = await posApi.orders.voidOne(propertyId, orderId, lineKey, { reason, approval });
        if (order) adopt(key, order);
        else drop(key);
      });
      await refresh();
      return ok;
    },
    /** The server's id for the order on a table, once it has one. */
    orderIdOf: (key: string): string | undefined => current.current[key]?.orderId,
    /** Stores a discount on the order; false, having said why, when refused. */
    discount: async (key: string, percent: number, reason: string, approval?: PosApproval): Promise<boolean> => {
      if (!(await flush(key))) return false;
      const ok = await queue(key, async () => {
        const orderId = current.current[key]?.orderId;
        if (orderId) await posApi.bills.discount(propertyId, orderId, { percent, reason, approval });
      });
      await refresh();
      return ok;
    },
    /** Pays the bill and frees the table; null, having said why, when refused. */
    settle: async (key: string, total: number, payments: { tender: Tender; amount: number }[], reservationId?: string): Promise<PosBillRow | null> => {
      if (!(await flush(key))) return null;
      let bill: PosBillRow | null = null;
      await queue(key, async () => {
        const orderId = current.current[key]?.orderId;
        // Already paid by the press before this one.
        if (!orderId) return;
        const idem = payKeys.current.get(orderId) ?? newId();
        payKeys.current.set(orderId, idem);
        bill = await posApi.bills.settle(propertyId, orderId, idem, { total, payments, reservationId });
        payKeys.current.delete(orderId);
        drop(key);
      });
      return bill;
    },
    /** Moves a kitchen ticket one step on. */
    advance: async (ticketId: string): Promise<void> => {
      const ticket = tickets.find((entry) => entry.id === ticketId);
      if (!ticket) return;
      writes.current += 1;
      try {
        await posApi.tickets.move(propertyId, ticketId, ticket.status === 'new' ? 'PREPARING' : ticket.status === 'preparing' ? 'READY' : 'SERVED');
      } catch (error) {
        toast('Not saved', { detail: (error as Error).message, tone: 'danger' });
      }
      writes.current += 1;
      await refresh();
    },
  };
}
