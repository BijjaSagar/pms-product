// Copy of pms-backend/src/modules/billing/utils/tax.ts, so the booking form totals what the server will save. Change both together.
/**
 * The tax on a booking, in whole minor units. A room is taxed by the slab its nightly value falls in (after its share
 * of the discount); add-ons are taxed at one rate. Tax is rounded once per rate over the whole booking and then spread
 * over the charges, so the charge lines always add up to the booking's tax exactly.
 */
export interface RoomSlab {
  /** Highest nightly value this slab covers; null on the last slab. */
  upTo: number | null;
  ratePercent: number;
}

export interface TaxRules {
  roomSlabs: RoomSlab[];
  extrasRatePercent: number;
}

/** India, GST on accommodation since 22 September 2025: 5% up to 7,500 a unit a night, 18% above. */
export const INDIA_TAX_RULES: TaxRules = {
  roomSlabs: [{ upTo: 7500, ratePercent: 5 }, { upTo: null, ratePercent: 18 }],
  extrasRatePercent: 5,
};
/** Elsewhere there is no rule to assume, so the flat 12% used before stays until one is set for the property. */
export const FLAT_TAX_RULES: TaxRules = { roomSlabs: [{ upTo: null, ratePercent: 12 }], extrasRatePercent: 12 };

export const defaultTaxRules = (country: string): TaxRules => (/^\s*(in|india)\s*$/i.test(country) ? INDIA_TAX_RULES : FLAT_TAX_RULES);

export interface PriceInput {
  nights: number;
  /** `ratePercent` keeps the rate a line was already priced with; without it the rules decide. */
  rooms: Array<{ nightlyMinor: number; ratePercent?: number | null }>;
  extras: Array<{ minor: number; ratePercent?: number | null }>;
  discountMinor: number;
  rules: TaxRules;
}

export interface Charge {
  kind: 'ROOM' | 'EXTRA';
  /** Position of the room or add-on in the input. */
  index: number;
  /** Night of the stay, from 0; 0 for an add-on. */
  night: number;
  /** Before discount and tax. */
  amountMinor: number;
  discountMinor: number;
  taxRate: number;
  taxMinor: number;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function priceBooking({ nights, rooms, extras, discountMinor, rules }: PriceInput) {
  const roomMinor = sum(rooms.map((room) => room.nightlyMinor * nights));
  const extrasMinor = sum(extras.map((extra) => extra.minor));
  const grossMinor = roomMinor + extrasMinor;
  const discounted = (gross: number) => (grossMinor > 0 ? Math.round((gross * discountMinor) / grossMinor) : 0);

  const roomRates = rooms.map((room) => {
    if (room.ratePercent != null) return room.ratePercent;
    const nightly = grossMinor > 0 ? (room.nightlyMinor * (grossMinor - discountMinor)) / grossMinor : 0;
    const slab = rules.roomSlabs.find((item) => item.upTo === null || nightly <= item.upTo * 100);
    return (slab ?? rules.roomSlabs[rules.roomSlabs.length - 1]!).ratePercent;
  });
  const extraRates = extras.map((extra) => extra.ratePercent ?? rules.extrasRatePercent);

  const items = [
    ...rooms.flatMap((room, index) =>
      Array.from({ length: nights }, (_, night) => ({ kind: 'ROOM' as const, index, night, amountMinor: room.nightlyMinor, taxRate: roomRates[index]! }))),
    ...extras.map((extra, index) => ({ kind: 'EXTRA' as const, index, night: 0, amountMinor: extra.minor, taxRate: extraRates[index]! })),
  ];

  let cumulativeGross = 0;
  const taxable = new Map<number, number>();
  const charges: Charge[] = items.map((item) => {
    const before = discounted(cumulativeGross);
    cumulativeGross += item.amountMinor;
    const share = discounted(cumulativeGross) - before;
    // Half up, in integers: the rate is held in hundredths of a percent.
    const taxOn = (minor: number) => Math.floor((minor * Math.round(item.taxRate * 100) + 5_000) / 10_000);
    const soFar = taxable.get(item.taxRate) ?? 0;
    const next = soFar + item.amountMinor - share;
    taxable.set(item.taxRate, next);
    return { ...item, discountMinor: share, taxMinor: taxOn(next) - taxOn(soFar) };
  });

  const taxMinor = sum(charges.map((charge) => charge.taxMinor));
  return { roomMinor, extrasMinor, taxMinor, totalMinor: grossMinor - discountMinor + taxMinor, roomRates, extraRates, charges };
}
