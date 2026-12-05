import { request } from './http';

/**
 * The petty cash book of one property (`pms-backend` `/properties/:id/petty-cash`): cash in, cash out and expenses.
 * Server only: there is no demo copy. Amounts arrive as "1234.50" strings, the way the server keeps them.
 */

export type EntryKind = 'CASH_IN' | 'CASH_OUT' | 'EXPENSE';
/** Cash in: SALE, EMPLOYEE (received from) or BANK (withdrawal). Cash out: EMPLOYEE (handed to) or BANK. */
export type Party = 'SALE' | 'EMPLOYEE' | 'BANK';

export interface Entry {
  id: string;
  kind: EntryKind;
  code: string;
  date: string;
  party: Party | null;
  employee: { id: string; name: string | null } | null;
  category: { id: string; name: string } | null;
  description: string;
  amount: string;
  createdBy: string;
  createdAt: string;
  voided: { at: string; by: string | null; reason: string | null } | null;
}

export interface BookEntry extends Entry {
  /** Cash in hand after this entry, in date order; a voided entry leaves it as it was. */
  balanceAfter: string;
}

export interface Book {
  from: string;
  to: string;
  openingBalance: string;
  closingBalance: string;
  /** Newest first. */
  entries: BookEntry[];
}

export interface Summary {
  currency: string;
  today: string;
  balance: string;
  from: string;
  to: string;
  cashIn: string;
  cashOut: string;
  expenses: string;
  entries: number;
  byCategory: { id: string | null; name: string; amount: string }[];
  /** What the next entry of each kind will be numbered; another entry made first can take it. */
  nextNumbers: Record<EntryKind, string>;
}

export interface Category {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface Employee {
  id: string;
  name: string;
  department: string | null;
}

export interface NewEntry {
  kind: EntryKind;
  date: string;
  party?: Party;
  employeeId?: string;
  categoryId?: string;
  description: string;
  amount: number;
}

const base = (propertyId: string) => `/properties/${propertyId}/petty-cash`;
const query = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  return search.size > 0 ? `?${search}` : '';
};

export const pettyCashApi = {
  summary: (propertyId: string, range: { from?: string; to?: string } = {}) => request<Summary>(`${base(propertyId)}/summary${query(range)}`),
  entries: (propertyId: string, filter: { kind?: EntryKind; from?: string; to?: string } = {}) => request<Book>(`${base(propertyId)}/entries${query(filter)}`),
  /** `key` makes a retried save record the entry once. */
  create: (propertyId: string, body: NewEntry, key: string) => request<Entry>(`${base(propertyId)}/entries`, { ...body, idempotencyKey: key }),
  void: (propertyId: string, entryId: string, reason: string) => request<Entry>(`${base(propertyId)}/entries/${entryId}/void`, { reason }),
  employees: (propertyId: string) => request<Employee[]>(`${base(propertyId)}/employees`),

  categories: (propertyId: string) => request<Category[]>(`${base(propertyId)}/expense-categories`),
  addCategory: (propertyId: string, name: string) => request<Category[]>(`${base(propertyId)}/expense-categories`, { name }),
  updateCategory: (propertyId: string, id: string, body: { name?: string; isActive?: boolean }) =>
    request<Category[]>(`${base(propertyId)}/expense-categories/${id}`, body, 'PATCH'),
};
