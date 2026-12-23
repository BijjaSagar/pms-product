import type { StockUnit } from '../shared/services/posStockApi';

export const UNITS: { id: StockUnit; short: string; label: string }[] = [
  { id: 'KG', short: 'kg', label: 'Kilogram (kg)' },
  { id: 'G', short: 'g', label: 'Gram (g)' },
  { id: 'L', short: 'l', label: 'Litre (l)' },
  { id: 'ML', short: 'ml', label: 'Millilitre (ml)' },
  { id: 'PCS', short: 'pcs', label: 'Piece (pcs)' },
];

const FITTING: Record<StockUnit, StockUnit[]> = { KG: ['G', 'KG'], G: ['G', 'KG'], L: ['ML', 'L'], ML: ['ML', 'L'], PCS: ['PCS'] };

/** The units a recipe may use for an item kept in `unit`, the smaller first. */
export const unitsFor = (unit: StockUnit): StockUnit[] => FITTING[unit];

export const shortUnit = (unit: StockUnit): string => UNITS.find((entry) => entry.id === unit)!.short;

/** "1.2 kg". */
export const qtyText = (qty: number, unit: StockUnit): string => `${qty.toLocaleString('en-IN', { maximumFractionDigits: 4 })} ${shortUnit(unit)}`;

/** Zero or more from what was typed; null while it is empty or not a number. */
export const typedNumber = (text: string): number | null => {
  const value = Number(text);
  return text.trim() === '' || !Number.isFinite(value) || value < 0 ? null : value;
};
