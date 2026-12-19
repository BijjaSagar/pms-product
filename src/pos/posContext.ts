import { createContext, useContext } from 'react';
import type {
  Approval,
  ApprovalRequest,
  ClosedShift,
  KitchenTicket,
  MenuItem,
  Named,
  Payment,
  PosTable,
  Printer,
  Sale,
} from './posData';
import type { OpenShift } from './posMath';

/** What Setup and Menu change: plain lists. */
export interface PosLists {
  outlets: Named[];
  stations: Named[];
  printers: Printer[];
  tables: PosTable[];
  menu: MenuItem[];
}

export interface PosStore extends PosLists {
  tickets: KitchenTicket[];
  sales: Sale[];
  approvals: Approval[];
  shift: OpenShift | null;
  closedShifts: ClosedShift[];
  dayClosedAt: string | null;
  setList: <K extends keyof PosLists>(key: K, next: PosLists[K]) => void;
  changeTable: (table: PosTable) => void;
  send: (table: PosTable) => void;
  /** Takes one of a line off the bill, including one already sent. */
  voidOne: (tableId: string, lineKey: string) => void;
  settle: (table: PosTable, payments: Payment[]) => Sale;
  refund: (saleId: string) => void;
  request: (request: ApprovalRequest, label: string, by: string) => void;
  decide: (approvalId: string, approve: boolean) => void;
  advance: (ticketId: string) => void;
  openShift: (float: number, by: string) => void;
  closeShift: (counted: number) => void;
  closeDay: () => void;
}

export const PosContext = createContext<PosStore | null>(null);

export function usePos(): PosStore {
  const store = useContext(PosContext);
  if (!store) throw new Error('usePos needs a PosProvider');
  return store;
}
