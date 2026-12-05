import type { LedgerEntry, RequestStatus } from '../../../shared/services/pettyCashApi';
import { amount } from '../../../shared/services/pettyCashApi';
import { formatCurrency } from '../../../shared/utils/currency';
import type { BadgeTone } from '../../../shared/utils/status';

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Waiting for approval', tone: 'warning' },
  PENDING_OWNER: { label: 'Above limit: waits for Owner', tone: 'warning' },
  APPROVED: { label: 'Approved, to pay', tone: 'info' },
  PAID: { label: 'Paid, bill due', tone: 'info' },
  SETTLED: { label: 'Settled', tone: 'success' },
  POSTED: { label: 'Posted', tone: 'neutral' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const LEDGER_TYPE: Record<LedgerEntry['type'], string> = {
  FUND_OPEN: 'Fund opened',
  DISBURSEMENT: 'Paid out',
  CHANGE_RETURNED: 'Change returned',
  REPLENISHMENT: 'Top-up',
  COUNT_VARIANCE: 'Count difference',
  CORRECTION: 'Correction',
};

/** "₹1,234.50" from the server's "1234.50". */
export const money = (value: string | null | undefined, currency: string): string => formatCurrency(amount(value), currency);

export const day = (iso: string | null | undefined): string =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** A typed amount as a number, or null when it is not one. */
export const parseAmount = (raw: string): number | null => {
  const value = Number(raw.trim());
  return raw.trim() !== '' && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
};
