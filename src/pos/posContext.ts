import type { PosApproval, PosDay, PosGuestRow } from '../shared/services/posApi';
import { createContext, useContext } from 'react';
import type {
  Approval,
  KitchenTicket,
  MenuItem,
  Named,
  OrderType,
  Payment,
  PosTable,
  Printer,
  Sale,
  Shift,
} from './posData';
import type { CashKind, PosSetupList } from '../shared/services/posApi';

/** A dish as the Menu screen saves it; no id for a new one. */
export type ItemDraft = Pick<MenuItem, 'name' | 'category' | 'price' | 'tax' | 'stationId'> & { id?: string };

/** What Setup and Menu show. */
export interface PosLists {
  outlets: Named[];
  stations: Named[];
  printers: Printer[];
  tables: PosTable[];
  /** What a menu item's category is picked from. */
  categories: Named[];
  menu: MenuItem[];
}

export interface PosStore extends PosLists {
  /** Delivery and room orders, which have no table. */
  takeaways: PosTable[];
  tickets: KitchenTicket[];
  sales: Sale[];
  approvals: Approval[];
  /** At most one per outlet. */
  openShifts: Shift[];
  closedShifts: Shift[];
  /** Who can approve with a PIN, and whether the signed-in person has set theirs. */
  approvers: { id: string; name: string }[];
  hasPin: boolean;
  /** Today's close; null for those who may not close it. */
  day: PosDay | null;
  /** False until the set-up, menu and orders have arrived from the server. */
  loaded: boolean;
  /** Set-up and menu changes are saved on the server; each resolves to false, having said why, when refused. */
  addSetup: (list: PosSetupList, body: { name: string; stationId?: string; outletId?: string; seats?: number }) => Promise<boolean>;
  renameSetup: (list: 'outlets' | 'categories', id: string, name: string) => Promise<boolean>;
  updateTable: (id: string, body: { name: string; seats: number }) => Promise<boolean>;
  removeSetup: (list: PosSetupList, id: string) => Promise<boolean>;
  saveItem: (item: ItemDraft) => Promise<boolean>;
  setAvailable: (itemId: string, available: boolean) => Promise<boolean>;
  /** Starts an order without a table and returns its id. */
  startOrder: (orderType: OrderType, outletId: string, stay?: { reservationId: string; room: string }) => string;
  /** Occupied rooms an order can be billed to. */
  roomsInHouse: () => Promise<{ reservationId: string; room: string }[]>;
  changeTable: (table: PosTable) => void;
  /** Saves what is waiting on this order now; false, having said why, when refused. */
  saveOrder: (tableId: string) => Promise<boolean>;
  /** Saves, then sends the new items to the kitchen. */
  send: (table: PosTable) => Promise<boolean>;
  /** The other table joins this one and its order moves over; false, having said why, when refused. */
  mergeTable: (tableId: string, otherId: string) => Promise<boolean>;
  /** Seats the guests at `toIds`, the first holding the order; false, having said why, when refused. */
  moveTable: (tableId: string, toIds: string[]) => Promise<boolean>;
  /** Takes a merged table out again; what was ordered stays with the main table. */
  separateTable: (tableId: string) => Promise<boolean>;
  /** Takes one of a line off the bill, including one already sent. */
  voidOne: (tableId: string, lineKey: string) => void;
  /** Voids one of a sent line, with a manager's PIN where needed. */
  voidSent: (tableId: string, lineKey: string, reason: string, approval?: PosApproval) => Promise<boolean>;
  /** Stores a discount on the order; false, having said why, when refused. */
  discount: (tableId: string, percent: number, reason: string, approval?: PosApproval) => Promise<boolean>;
  /** Takes the payments and frees the table; null, having said why, when refused. */
  settle: (table: PosTable, payments: Payment[]) => Promise<Sale | null>;
  inHouse: () => Promise<PosGuestRow[]>;
  /** Leaves a void for a manager to answer. */
  askVoid: (tableId: string, lineKey: string, reason: string) => Promise<boolean>;
  decide: (approvalId: string, approve: boolean) => Promise<boolean>;
  setPin: (pin: string) => Promise<boolean>;
  refund: (saleId: string, reason: string, approval?: PosApproval) => Promise<boolean>;
  advance: (ticketId: string) => void;
  openShift: (outletId: string, float: number) => Promise<boolean>;
  moveCash: (shiftId: string, kind: CashKind, amount: number, reason: string) => Promise<boolean>;
  closeShift: (shiftId: string, counted: number) => Promise<boolean>;
  handover: (shiftId: string, amount: number) => Promise<boolean>;
  closeDay: () => Promise<boolean>;
  reopenDay: (reason: string) => Promise<boolean>;
}

export const PosContext = createContext<PosStore | null>(null);

export function usePos(): PosStore {
  const store = useContext(PosContext);
  if (!store) throw new Error('usePos needs a PosProvider');
  return store;
}
