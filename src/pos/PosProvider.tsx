import { useState, type ReactNode } from 'react';
import { toast } from '../shared/utils/toast';
import { PosContext, type PosLists, type PosStore } from './posContext';
import {
  SAMPLE_MENU,
  SAMPLE_OUTLETS,
  SAMPLE_PRINTERS,
  SAMPLE_SALES,
  SAMPLE_STATIONS,
  SAMPLE_TABLES,
  SAMPLE_TICKETS,
  clock,
  newId,
  type Approval,
  type ClosedShift,
  type KitchenTicket,
  type PosTable,
  type Sale,
} from './posData';
import { expectedCash, type OpenShift } from './posMath';

const clear = ({ id, name, outletId, seats }: PosTable): PosTable => ({ id, name, outletId, seats, lines: [], billAsked: false, discount: 0 });

/**
 * The POS has no server side yet: everything is sample data held here, so every screen and the header figures agree
 * with each other until the page is reloaded.
 */
export function PosProvider({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState<PosLists>({
    outlets: SAMPLE_OUTLETS,
    stations: SAMPLE_STATIONS,
    printers: SAMPLE_PRINTERS,
    tables: SAMPLE_TABLES,
    menu: SAMPLE_MENU,
  });
  const [tickets, setTickets] = useState(SAMPLE_TICKETS);
  const [sales, setSales] = useState(SAMPLE_SALES);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [shift, setShift] = useState<OpenShift | null>(null);
  const [closedShifts, setClosedShifts] = useState<ClosedShift[]>([]);
  const [dayClosedAt, setDayClosedAt] = useState<string | null>(null);

  const setList: PosStore['setList'] = (key, next) => setLists((all) => ({ ...all, [key]: next }));
  const changeTables = (change: (table: PosTable) => PosTable) => setLists((all) => ({ ...all, tables: all.tables.map(change) }));
  const changeTable: PosStore['changeTable'] = (next) => {
    const stamped = next.lines.length && !next.openedAt ? { ...next, openedAt: Date.now() } : next;
    changeTables((table) => (table.id === stamped.id ? stamped : table));
  };

  const voidOne: PosStore['voidOne'] = (tableId, lineKey) => {
    const table = lists.tables.find((entry) => entry.id === tableId);
    const line = table?.lines.find((entry) => entry.key === lineKey);
    if (!table || !line) return;
    const lines = table.lines
      .map((entry) => (entry.key === lineKey ? { ...entry, qty: entry.qty - 1, sent: Math.min(entry.sent, entry.qty - 1) } : entry))
      .filter((entry) => entry.qty > 0);
    changeTable(lines.length ? { ...table, lines } : clear(table));
    // The kitchen never had an unsent one, so its tickets stay as they are.
    if (line.qty > line.sent) return;
    // Take it off the newest ticket that still carries it, so the kitchen stops cooking it.
    setTickets((all) => {
      const target = [...all].reverse().find((ticket) => ticket.table === table.name && ticket.items.some((item) => item.name === line.name));
      if (!target) return all;
      const items = target.items.map((item) => (item.name === line.name ? { ...item, qty: item.qty - 1 } : item)).filter((item) => item.qty > 0);
      return all.flatMap((ticket) => (ticket !== target ? [ticket] : items.length ? [{ ...ticket, items }] : []));
    });
  };

  const refund: PosStore['refund'] = (saleId) => setSales((all) => all.map((sale) => (sale.id === saleId ? { ...sale, refunded: true } : sale)));

  const store: PosStore = {
    ...lists,
    tickets,
    sales,
    approvals,
    shift,
    closedShifts,
    dayClosedAt,
    setList,
    changeTable,
    voidOne,
    refund,
    send: (table) => {
      const pending = table.lines.filter((line) => line.qty > line.sent);
      const fresh: KitchenTicket[] = [...new Set(pending.map((line) => line.stationId))].map((stationId) => ({
        id: newId(),
        table: table.name,
        stationId,
        at: Date.now(),
        status: 'new',
        note: table.note,
        items: pending.filter((line) => line.stationId === stationId).map((line) => ({ name: line.name, qty: line.qty - line.sent, note: line.note })),
      }));
      setTickets((all) => [...all, ...fresh]);
      changeTable({ ...table, lines: table.lines.map((line) => ({ ...line, sent: line.qty })) });
      const names = lists.stations.filter((station) => fresh.some((ticket) => ticket.stationId === station.id)).map((station) => station.name);
      toast('Order sent', { detail: `Table ${table.name} → ${names.join(', ')}`, tone: 'success' });
    },
    settle: (table, payments) => {
      const sale: Sale = {
        id: newId(),
        number: Math.max(0, ...sales.map((entry) => entry.number)) + 1,
        outletId: table.outletId,
        table: table.name,
        items: table.lines.map((line) => ({ name: line.name, qty: line.qty, price: line.price, tax: line.tax })),
        discount: table.discount,
        payments,
        refunded: false,
      };
      setSales((all) => [...all, sale]);
      changeTable(clear(table));
      return sale;
    },
    request: (request, label, by) => {
      setApprovals((all) => [...all, { ...request, id: newId(), label, by, status: 'waiting' }]);
      toast('Sent to the manager', { detail: label, tone: 'info' });
    },
    decide: (approvalId, approve) => {
      const found = approvals.find((entry) => entry.id === approvalId);
      if (!found) return;
      setApprovals((all) => all.map((entry) => (entry.id === approvalId ? { ...entry, status: approve ? 'approved' : 'refused' } : entry)));
      if (!approve) return;
      if (found.kind === 'void') voidOne(found.tableId, found.lineKey);
      if (found.kind === 'refund') refund(found.saleId);
      if (found.kind === 'discount') changeTables((table) => (table.id === found.tableId ? { ...table, discount: found.percent } : table));
    },
    advance: (ticketId) =>
      setTickets((all) =>
        all.flatMap((ticket) => {
          if (ticket.id !== ticketId) return [ticket];
          if (ticket.status === 'ready') return [];
          return [{ ...ticket, status: ticket.status === 'new' ? ('preparing' as const) : ('ready' as const) }];
        }),
      ),
    openShift: (float, by) => {
      setShift({ float, openedBy: by, openedAt: clock(), afterBill: Math.max(0, ...sales.map((sale) => sale.number)) });
      setDayClosedAt(null);
    },
    closeShift: (counted) => {
      if (!shift) return;
      const { afterBill: _afterBill, ...opened } = shift;
      setClosedShifts((all) => [...all, { ...opened, closedAt: clock(), counted, expected: expectedCash(shift, sales) }]);
      setShift(null);
    },
    closeDay: () => setDayClosedAt(clock()),
  };

  return <PosContext.Provider value={store}>{children}</PosContext.Provider>;
}
