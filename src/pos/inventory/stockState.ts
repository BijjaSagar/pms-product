import type { StockItem } from '../../shared/services/posStockApi';

/** `short`: less than nothing, so more was cooked than the books held. */
export type StockState = 'uncounted' | 'short' | 'out' | 'low' | 'ok';

export const levelAt = (item: StockItem, outletId: string) => item.levels.find((level) => level.outletId === outletId);

export function stateOf(item: StockItem, outletId: string): StockState {
  const level = levelAt(item, outletId);
  if (!level) return 'uncounted';
  if (level.qty < 0) return 'short';
  if (level.qty === 0) return 'out';
  return level.reorderLevel > 0 && level.qty <= level.reorderLevel ? 'low' : 'ok';
}
