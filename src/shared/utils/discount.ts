// Copy of pms-backend/src/modules/billing/utils/discount.ts, so the booking form shows the discount the server will save. Change both together.
/** How a discount was given, so it can be worked out again when the price of the booking changes. */
export interface DiscountTerms {
  /** NET comes off the price before tax, GROSS off the total with tax. */
  basis: 'NET' | 'GROSS';
  by: 'FIXED' | 'PERCENT';
  /** An amount of money, or a percentage. */
  value: number;
  /** Nothing is charged, whatever the price becomes. */
  complimentary: boolean;
  note: string | null;
}

/** The terms of a discount known only by its amount. */
export const fixedDiscount = (amountMinor: number): DiscountTerms | null =>
  (amountMinor > 0 ? { basis: 'NET', by: 'FIXED', value: amountMinor / 100, complimentary: false, note: null } : null);

/**
 * The discount before tax, in minor units. `totalWith` gives the total with tax for such a discount. More than
 * `grossMinor` means that the discount is larger than the price.
 */
export function discountMinorOf(terms: DiscountTerms | null, grossMinor: number, totalWith: (discountMinor: number) => number): number {
  if (!terms) return 0;
  if (terms.complimentary) return grossMinor;
  const before = terms.basis === 'GROSS' ? totalWith(0) : grossMinor;
  const off = Math.round(terms.by === 'PERCENT' ? (before * terms.value) / 100 : terms.value * 100);
  if (terms.basis === 'NET') return off;
  if (off >= before) return grossMinor + off - before;
  // The tax depends on the price after discount, so the discount is searched for: the smallest that takes this much off.
  let [low, high] = [0, grossMinor];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (totalWith(middle) <= before - off) high = middle;
    else low = middle + 1;
  }
  return low;
}
