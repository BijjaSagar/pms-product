import { request } from './http';

/** BAR is the base price; a PACKAGE has its own prices; a DERIVED plan follows another plan by a percentage. */
export type RatePlanKind = 'BAR' | 'PACKAGE' | 'DERIVED';
/** Where a night's price came from: the plan's base, a season, a price set for that day, or the plan it follows. */
export type PriceSource = 'BASE' | 'SEASON' | 'DATED' | 'DERIVED';

/** Amounts are sent as numbers and come back as "1234.00". */
export interface PlanCategory {
  roomCategoryId: string;
  roomCategoryName: string;
  /** The price for the category's base occupancy; null on a DERIVED plan. */
  baseAmount: string | null;
  singleAmount: string | null;
  extraAdultAmount: string | null;
  extraChildAmount: string | null;
}

export interface RatePlan {
  id: string;
  /** Bookings name the plan by this code; it never changes. */
  code: string;
  name: string;
  kind: RatePlanKind;
  mealPlanCode: string;
  mealPlanName: string;
  derivedFromId: string | null;
  adjustmentPct: number;
  color: string;
  description: string;
  isActive: boolean;
  categories: PlanCategory[];
  updatedAt: string;
}

export interface PlanCategoryInput {
  roomCategoryId: string;
  baseAmount?: number | null;
  singleAmount?: number | null;
  extraAdultAmount?: number | null;
  extraChildAmount?: number | null;
}

export interface RatePlanInput {
  name: string;
  mealPlanCode: string;
  derivedFromId?: string | null;
  adjustmentPct?: number;
  color: string;
  description?: string;
  isActive?: boolean;
  categories: PlanCategoryInput[];
}

export interface Season {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  adjustmentPct: number;
  isActive: boolean;
}

export interface SeasonInput {
  name: string;
  startDate: string;
  endDate: string;
  adjustmentPct: number;
  isActive?: boolean;
}

export interface DayRestriction {
  minStay: number | null;
  maxStay: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
}

export interface CalendarDay {
  date: string;
  amount: string | null;
  singleAmount: string | null;
  extraAdultAmount: string | null;
  extraChildAmount: string | null;
  source: PriceSource | null;
  restriction: DayRestriction;
  freeRooms: number;
}

export interface CalendarRow {
  planId: string;
  planCode: string;
  roomCategoryId: string;
  roomCategoryName: string;
  days: CalendarDay[];
}

export interface PriceInput {
  amount: number;
  singleAmount?: number | null;
  extraAdultAmount?: number | null;
  extraChildAmount?: number | null;
}

/** A field left out keeps what is stored; a null stay length removes it. */
export type RestrictionInput = Partial<DayRestriction>;

/** One day of one plan and category. A null price or restriction removes it; left out keeps it. */
export interface CalendarCellInput {
  planId: string;
  roomCategoryId: string;
  date: string;
  price?: PriceInput | null;
  restriction?: RestrictionInput | null;
}

export interface BulkUpdateInput {
  from: string;
  to: string;
  /** ISO weekdays, 1 Monday to 7 Sunday; every day when left out. */
  weekdays?: number[];
  planIds: string[];
  /** Every category each plan sells when left out. */
  roomCategoryIds?: string[];
  price?: { set?: PriceInput; adjustPct?: number };
  restriction?: RestrictionInput;
}

export interface Promotion {
  id: string;
  name: string;
  discountKind: 'PERCENT' | 'AMOUNT';
  /** A percentage, or an amount off each night: "250.00". */
  value: string;
  stayFrom: string;
  stayTo: string;
  bookFrom: string | null;
  bookTo: string | null;
  minNights: number | null;
  isActive: boolean;
  ratePlanIds: string[];
}

export interface PromotionInput {
  name: string;
  discountKind: Promotion['discountKind'];
  value: number;
  stayFrom: string;
  stayTo: string;
  bookFrom?: string | null;
  bookTo?: string | null;
  minNights?: number | null;
  isActive?: boolean;
  ratePlanIds: string[];
}

export interface RateHistoryEntry {
  id: string;
  /** `rate-plan.create`, `rate-calendar.bulk`, `promotion.update`, ... */
  action: string;
  actorName: string;
  at: string;
  detail: Record<string, unknown> | null;
}

export interface QuoteLine {
  planId: string;
  planCode: string;
  planName: string;
  mealPlanCode: string;
  roomCategoryId: string;
  roomCategoryName: string;
  freeRooms: number;
  nights: Array<{ date: string; amount: string | null }>;
  /** For the stay, before tax; null when a night has no price. */
  total: string | null;
  promotion: { id: string; name: string } | null;
  /** Why the plan cannot be sold for this stay, or null. */
  blockedBy: string | null;
}

const base = (propertyId: string) => `/properties/${encodeURIComponent(propertyId)}/rates`;
const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]]))).toString();

/**
 * A property's rates, kept on the server: plans, seasons, the rate calendar with restrictions, promotions,
 * history and quotes. Everyone with `rate.read` reads them; the owner and the Property Admin change them.
 */
export const rateApi = {
  plans: (propertyId: string) => request<RatePlan[]>(`${base(propertyId)}/plans`),
  createPlan: (propertyId: string, body: RatePlanInput & { code: string; kind: RatePlanKind }) => request<RatePlan>(`${base(propertyId)}/plans`, body),
  updatePlan: (propertyId: string, planId: string, body: Partial<RatePlanInput>) => request<RatePlan>(`${base(propertyId)}/plans/${planId}`, body, 'PATCH'),
  removePlan: (propertyId: string, planId: string) => request<void>(`${base(propertyId)}/plans/${planId}`, undefined, 'DELETE'),

  seasons: (propertyId: string) => request<Season[]>(`${base(propertyId)}/seasons`),
  createSeason: (propertyId: string, body: SeasonInput) => request<Season>(`${base(propertyId)}/seasons`, body),
  updateSeason: (propertyId: string, seasonId: string, body: Partial<SeasonInput>) => request<Season>(`${base(propertyId)}/seasons/${seasonId}`, body, 'PATCH'),
  removeSeason: (propertyId: string, seasonId: string) => request<void>(`${base(propertyId)}/seasons/${seasonId}`, undefined, 'DELETE'),

  /** At most 62 days at a time; every active plan when `planId` is left out. */
  calendar: (propertyId: string, from: string, to: string, planId?: string) =>
    request<{ from: string; to: string; rows: CalendarRow[] }>(`${base(propertyId)}/calendar?${query({ from, to, planId })}`),
  setCalendar: (propertyId: string, cells: CalendarCellInput[]) => request<{ updated: number }>(`${base(propertyId)}/calendar`, { cells }, 'PUT'),
  bulkUpdate: (propertyId: string, body: BulkUpdateInput) => request<{ updated: number }>(`${base(propertyId)}/calendar/bulk`, body),

  promotions: (propertyId: string) => request<Promotion[]>(`${base(propertyId)}/promotions`),
  createPromotion: (propertyId: string, body: PromotionInput) => request<Promotion>(`${base(propertyId)}/promotions`, body),
  updatePromotion: (propertyId: string, promotionId: string, body: Partial<PromotionInput>) =>
    request<Promotion>(`${base(propertyId)}/promotions/${promotionId}`, body, 'PATCH'),
  removePromotion: (propertyId: string, promotionId: string) => request<void>(`${base(propertyId)}/promotions/${promotionId}`, undefined, 'DELETE'),

  history: (propertyId: string, limit = 50) => request<RateHistoryEntry[]>(`${base(propertyId)}/history?${query({ limit })}`),
  quote: (propertyId: string, params: { checkIn: string; checkOut: string; adults?: number; children?: number; planId?: string }) =>
    request<QuoteLine[]>(`${base(propertyId)}/quote?${query(params)}`),
};
