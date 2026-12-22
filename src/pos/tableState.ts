import type { PosTable } from './posData';

export type TableState = 'free' | 'busy' | 'bill';

export const stateOf = (table: PosTable): TableState => (table.billAsked ? 'bill' : table.lines.length > 0 ? 'busy' : 'free');

/** The same colour and words for a table's state on every screen. */
export const STATE_TONE = { free: 'success', busy: 'info', bill: 'warning' } as const;
export const STATE_STRIPE: Record<TableState, string> = { free: 'bg-success-text', busy: 'bg-info-text', bill: 'bg-warning-text' };
export const STATE_LABEL: Record<TableState, string> = { free: 'Free', busy: 'Occupied', bill: 'Bill asked' };

/** "T4" after "T3"; empty when the name does not end in a number. */
export function nextName(name: string): string {
  const match = /^(.*?)(\d+)$/.exec(name);
  return match ? `${match[1]}${String(Number(match[2]) + 1).padStart(match[2]!.length, '0')}` : '';
}
