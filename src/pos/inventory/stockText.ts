import type { StockUnit } from '../../shared/services/posStockApi';
import { clock } from '../posData';
import { qtyText } from '../stockUnits';

/** "+0.5 kg" or "-0.05 kg". */
export const signed = (qty: number, unit: StockUnit): string => `${qty > 0 ? '+' : ''}${qtyText(qty, unit)}`;

export const dayAndTime = (at: number): string => `${new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${clock(at)}`;
