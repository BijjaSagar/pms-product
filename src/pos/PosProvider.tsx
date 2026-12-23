import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../shared/features/auth/AuthContext';
import { posApi } from '../shared/services/posApi';
import { toast } from '../shared/utils/toast';
import { PosContext, type PosLists, type PosStore } from './posContext';
import { TAX_CATEGORIES, billOf, titleOf, taxOf, type PosTable } from './posData';
import { saleOf, usePosBilling } from './usePosBilling';
import { blankOrder, usePosOrders, type Running } from './usePosOrders';

const TENDER = { Cash: 'CASH', Card: 'CARD', UPI: 'UPI', Room: 'ROOM' } as const;

const NOTHING: PosLists = { outlets: [], stations: [], printers: [], tables: [], categories: [], menu: [] };
/** How often the set-up and menu are asked for again, so a change made on another device shows. */
const REFRESH_MS = 15_000;

/** Everything the POS screens show comes from the server. */
export function PosProvider({ children }: { children: ReactNode }) {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const running = usePosOrders(propertyId, { read: can('pos.read'), take: can('pos.manage'), kitchen: can('kitchen.read') });
  const [lists, setLists] = useState<PosLists>(NOTHING);
  const [loaded, setLoaded] = useState(false);
  const billing = usePosBilling(propertyId, can('pos.read'), can('pos.approve'));
  const latest = useRef(0);
  const failing = useRef(false);
  /** Tables whose payment is being taken, so a second press does nothing. */
  const paying = useRef(new Set<string>());

  const load = useCallback(async () => {
    const call = ++latest.current;
    try {
      const catalog = await posApi.catalog(propertyId);
      // A slower, older answer must not put back what a newer one has changed.
      if (call !== latest.current) return;
      failing.current = false;
      setLists({
        outlets: catalog.outlets,
        stations: catalog.stations,
        printers: catalog.printers,
        tables: catalog.tables.map((table) => ({ ...table, lines: [], billAsked: false, discount: 0 })),
        categories: catalog.categories,
        menu: catalog.items.map(({ price, taxRate, ...item }) => ({
          ...item,
          price: Number(price),
          tax: TAX_CATEGORIES.find((category) => category.rate === taxRate)?.id ?? 'none',
        })),
      });
      setLoaded(true);
    } catch (error) {
      // Said once, not every time the refresh fails.
      if (call === latest.current && !failing.current) {
        failing.current = true;
        toast('The POS set-up could not be loaded', { detail: (error as Error).message, tone: 'danger' });
      }
    }
  }, [propertyId]);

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

  // An order that opened, moved or closed may have merged or freed tables, here or on another device, and any change to
  // one leaves more or less of a dish.
  const openOrders = Object.entries(running.orders)
    .map(([key, order]) => `${key}:${order.orderId ?? ''}:${order.version}`)
    .sort()
    .join();
  useEffect(() => {
    const soon = setTimeout(() => void load(), 0);
    return () => clearTimeout(soon);
  }, [openOrders, load]);

  const change = async (work: () => Promise<unknown>): Promise<boolean> => {
    try {
      await work();
      return true;
    } catch (error) {
      toast('Not saved', { detail: (error as Error).message, tone: 'danger' });
      return false;
    } finally {
      await load();
    }
  };
  /** A table or a delivery order as the screens see it: its place joined with the order running on it. */
  const shown = (place: Pick<PosTable, 'id' | 'name' | 'outletId' | 'seats' | 'takeaway'>, order?: Running): PosTable => ({
    ...(order ?? { lines: [], billAsked: false }),
    discount: order?.discount ?? 0,
    id: place.id,
    name: place.name,
    outletId: place.outletId,
    seats: place.seats,
    takeaway: place.takeaway,
  });
  const tables = lists.tables.map((table) => ({
    ...shown(table, running.orders[table.id]),
    joinedTo: table.joinedTo,
    joined: lists.tables.filter((other) => other.joinedTo === table.id).map(({ id, name, seats }) => ({ id, name, seats })),
  }));
  const takeaways = Object.entries(running.orders)
    .filter(([, order]) => !order.atTable)
    .map(([id, order]) =>
      shown({ id, name: order.room ?? `${order.orderType} ${order.number ? `#${order.number}` : '(new)'}`, outletId: order.outletId, seats: 0, takeaway: true }, order),
    );
  const find = (id: string) => [...tables, ...takeaways].find((entry) => entry.id === id);

  const changeTable: PosStore['changeTable'] = (next) => {
    const { id, name: _name, seats: _seats, joinedTo: _joinedTo, joined: _joined, takeaway, ...order } = next;
    const before = running.orders[id] ?? blankOrder(next.outletId, !takeaway, 'Dine In');
    running.put(id, { ...before, ...order, openedAt: order.openedAt ?? (order.lines.length ? Date.now() : undefined) });
  };

  /** Takes one off a line the kitchen has not had; a sent one goes through `voidSent`. */
  const voidOne: PosStore['voidOne'] = (tableId, lineKey) => {
    const table = find(tableId);
    if (!table) return;
    const lines = table.lines
      .map((entry) => (entry.key === lineKey ? { ...entry, qty: entry.qty - 1, sent: Math.min(entry.sent, entry.qty - 1) } : entry))
      .filter((entry) => entry.qty > 0);
    changeTable({ ...table, lines, ...(lines.length ? {} : { billAsked: false }) });
  };

  const store: PosStore = {
    ...lists,
    tables,
    takeaways,
    tickets: running.tickets,
    sales: billing.sales,
    approvals: billing.approvals,
    approvers: billing.approvers,
    hasPin: billing.hasPin,
    day: billing.day,
    openShifts: billing.openShifts,
    closedShifts: billing.closedShifts,
    loaded: loaded && running.loaded,
    addSetup: (list, body) => change(() => posApi.setup.add(propertyId, list, body)),
    renameSetup: (list, id, name) => change(() => posApi.setup.rename(propertyId, list, id, name)),
    updateTable: (id, body) => change(() => posApi.setup.updateTable(propertyId, id, body)),
    removeSetup: (list, id) => change(() => posApi.setup.remove(propertyId, list, id)),
    saveItem: ({ id, tax, ...item }) => {
      const body = { ...item, taxRate: taxOf(tax).rate };
      return change(() => (id ? posApi.items.update(propertyId, id, body) : posApi.items.create(propertyId, body)));
    },
    setAvailable: (itemId, available) => change(() => posApi.items.setAvailable(propertyId, itemId, available)),
    roomsInHouse: () => posApi.rooms(propertyId),
    startOrder: (orderType, outletId, stay) => {
      // Its id is what the server is given, so it keeps this id on every device.
      const order = { ...blankOrder(outletId, false, orderType), ...(stay ? { reservationId: stay.reservationId, room: `Room ${stay.room}` } : {}) };
      running.put(order.idem, order);
      return order.idem;
    },
    changeTable,
    saveOrder: running.flush,
    mergeTable: async (tableId, otherId) => {
      const done = await running.merge(tableId, otherId);
      await load();
      return done;
    },
    moveTable: async (tableId, toIds) => {
      const done = await running.move(tableId, toIds);
      await load();
      return done;
    },
    separateTable: (tableId) => change(() => posApi.orders.separate(propertyId, tableId)),
    voidOne,
    voidSent: async (tableId, lineKey, reason, approval) => {
      const done = await running.voidSent(tableId, lineKey, reason, approval);
      await billing.load();
      return done;
    },
    send: async (table) => {
      const stations = await running.send(table.id);
      if (stations?.length) toast('Order sent', { detail: `${titleOf(table)} → ${stations.join(', ')}`, tone: 'success' });
      return stations !== null;
    },
    discount: async (tableId, percent, reason, approval) => {
      const done = await running.discount(tableId, percent, reason, approval);
      await billing.load();
      return done;
    },
    inHouse: billing.inHouse,
    settle: async (table, payments) => {
      if (paying.current.has(table.id)) return null;
      paying.current.add(table.id);
      const bill = await running.settle(
        table.id,
        billOf(table.lines, table.discount).total,
        payments.map(({ method, amount }) => ({ tender: TENDER[method], amount })),
        payments.find((payment) => payment.reservationId)?.reservationId,
      );
      // Freed only after the screen has moved on, so a late second press finds nothing to pay.
      setTimeout(() => paying.current.delete(table.id), 1_000);
      await billing.load();
      return bill ? saleOf(bill) : null;
    },
    askVoid: async (tableId, lineKey, reason) => {
      if (!(await running.flush(tableId))) return false;
      const orderId = running.orderIdOf(tableId);
      if (!orderId) return false;
      const done = await billing.ask(orderId, lineKey, reason);
      if (done) toast('Sent to the manager', { tone: 'info' });
      return done;
    },
    decide: billing.decide,
    setPin: billing.setPin,
    refund: billing.refund,
    advance: (ticketId) => void running.advance(ticketId),
    openShift: billing.openShift,
    moveCash: billing.moveCash,
    closeShift: billing.closeShift,
    handover: billing.handover,
    closeDay: billing.closeDay,
    reopenDay: billing.reopenDay,
  };

  return <PosContext.Provider value={store}>{children}</PosContext.Provider>;
}
