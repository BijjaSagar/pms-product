import type { Entry, EntryKind, Party } from '../../../shared/services/pettyCashApi';
import { formatCurrency } from '../../../shared/utils/currency';
import { showDate } from '../../../shared/utils/date';

export const KIND: Record<EntryKind, { label: string; noun: string; add: string }> = {
  CASH_IN: { label: 'Cash in', noun: 'cash in', add: 'Cash in' },
  CASH_OUT: { label: 'Cash out', noun: 'cash out', add: 'Cash out' },
  EXPENSE: { label: 'Cash expense', noun: 'expense', add: 'Expense' },
};

/** The choices of where cash came from (cash in) or went to (cash out). */
export const PARTY_OPTIONS: Record<Exclude<EntryKind, 'EXPENSE'>, { value: Party; label: string }[]> = {
  CASH_IN: [
    { value: 'SALE', label: 'Sale' },
    { value: 'EMPLOYEE', label: 'Received from employee' },
    { value: 'BANK', label: 'Bank withdrawal' },
  ],
  CASH_OUT: [
    { value: 'EMPLOYEE', label: 'Handed over to employee' },
    { value: 'BANK', label: 'Bank deposit' },
  ],
};

/** "Sale", "From Ravi", "Bank withdrawal", "To Ravi", "Bank deposit", or the expense's category. */
export function counterparty(entry: Entry): string {
  if (entry.kind === 'EXPENSE') return entry.category?.name ?? '—';
  if (entry.party === 'EMPLOYEE') return `${entry.kind === 'CASH_IN' ? 'From' : 'To'} ${entry.employee?.name ?? 'employee'}`;
  if (entry.party === 'BANK') return entry.kind === 'CASH_IN' ? 'Bank withdrawal' : 'Bank deposit';
  return 'Sale';
}

/** "₹1,234.50" from the server's "1234.50". */
export const money = (value: string | number | null | undefined, currency: string): string => formatCurrency(Number(value ?? 0), currency);

export const day = (iso: string | null | undefined): string => showDate(iso);


/** A typed amount as a number, or null when it is not one. */
export const parseAmount = (raw: string): number | null => {
  const value = Number(raw.trim());
  return raw.trim() !== '' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
};
