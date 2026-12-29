import { request } from './http';
import { roomListingApi, type RoomDetails } from './roomListingApi';
import { isServerProperty } from './serverProperty';

export interface RatePlanRecord {
  id: string;
  color: string;
  code: string;
  name: string;
  roomTypes: string[];
  channels: string[];
  isDefault?: boolean;
  status: 'Active' | 'Inactive' | 'Scheduled';
  description: string;
  mealPlan: string;
  cancellationPolicy: string;
  adjustmentPct: number;
  /** The advance this plan asks for; null follows the booking rules. Kept only on the server. */
  advanceRule?: 'NONE' | 'FIRST_NIGHT' | 'PERCENT' | 'FULL' | null;
  advancePercent?: number | null;
  refundable?: boolean;
  /** Offered in a new booking beside the price of the day. */
  deskOffer?: boolean;
}

/** What the plan window asks for. The prices to start from are used only for a new plan. */
export interface RatePlanInput {
  name: string;
  color: string;
  copyFromId: string;
  changePct: number;
  advanceRule: 'NONE' | 'FIRST_NIGHT' | 'PERCENT' | 'FULL' | null;
  advancePercent: number | null;
  refundable: boolean;
  deskOffer: boolean;
}

export type RatePlanUpdateInput = Partial<Omit<RatePlanRecord, 'id' | 'code' | 'isDefault'>>;

export type RateSalesChannel = 'Direct' | 'OTA' | 'Agent' | 'BookingEngine' | 'Meta' | 'OTA-B2B';
export type RateOccupancy = 'Single' | 'Double' | 'Extra Person' | 'Extra Child';
export type RateWeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface ChannelOccupancyRate {
  occupancy: RateOccupancy;
  allDays: number;
  dayWise?: Partial<Record<RateWeekDay, number>>;
}

export interface ChannelMealPlanRates {
  mealPlan: string;
  rates: ChannelOccupancyRate[];
}

export interface ChannelCategoryRates {
  categoryId: string;
  categoryName: string;
  mealPlans: ChannelMealPlanRates[];
}

export interface PlanChannelRatesResponse {
  propertyId: string;
  planId: string;
  channel: RateSalesChannel;
  currency: string;
  updatedAt: string;
  categories: ChannelCategoryRates[];
}

export interface PackageCategorySelection {
  mealPlans: string[];
  occupancies: RateOccupancy[];
}

export interface PackageConditions {
  cutOffDays: { enabled: boolean; value: number };
  lastMinute: { enabled: boolean; value: number };
  maxBookings: { enabled: boolean; value: number };
  checkInRange: { enabled: boolean; from: string; to: string };
  checkOutRange: { enabled: boolean; from: string; to: string };
  stayDaysOfWeek: { enabled: boolean; days: RateWeekDay[] };
  applicableOnPayAtHotel: boolean;
}

export interface RatePackageInput {
  name: string;
  color: string;
  prorata: boolean;
  losLinked: boolean;
  enablePayAtHotel: boolean;
  overrideInclusions: boolean;
  overrideTcs: boolean;
  showAtBookingEngine: boolean;
  bookingCreationFrom: string;
  bookingCreationTo: string;
  categorySelections: Record<string, PackageCategorySelection>;
  conditions: PackageConditions;
}

export interface RatePackage extends RatePackageInput {
  id: string;
  propertyId: string;
  packageType: string;
  createdAt: string;
  updatedAt: string;
}

export type PlannerMode = 'bar' | 'packages';

export interface PlannerYearResponse {
  propertyId: string;
  year: number;
  mode: PlannerMode;
  /** Map of ISO date (YYYY-MM-DD) -> assigned rate plan or package id. */
  assignments: Record<string, string>;
  /** Estimated occupancy % per ISO date for planner context. */
  occupancyPct: Record<string, number>;
  updatedAt: string;
}

export interface StayNightQuote {
  date: string;
  planId: string;
  planName: string;
  planColor: string;
  rate: number;
}

export interface StayRoomQuote {
  roomTypeId: string;
  mealPlan: string;
  adults: number;
  children: number;
  /** False when a night has no price for this room, meal plan and number of guests. */
  hasRate: boolean;
  total: number;
  averageNightlyRate: number;
  nights: StayNightQuote[];
}

export interface StayQuoteRequest {
  checkIn: string;
  checkOut: string;
  channel: RateSalesChannel;
  rooms: Array<{
    roomTypeId: string;
    mealPlan: string;
    adults: number;
    children: number;
    /** The plan to price the room at; without it, each night has the price of the day. */
    planId?: string;
  }>;
}

export interface StayQuoteResponse {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  channel: RateSalesChannel;
  nightsCount: number;
  rooms: StayRoomQuote[];
}

export function salesChannelFromBookingSource(source: string): RateSalesChannel {
  const normalized = source.trim().toLowerCase();
  if (normalized === 'ota') return 'OTA';
  if (normalized === 'agent') return 'Agent';
  if (normalized === 'booking engine' || normalized === 'bookingengine') return 'BookingEngine';
  if (normalized === 'meta') return 'Meta';
  if (normalized === 'ota-b2b') return 'OTA-B2B';
  return 'Direct';
}

interface OccupancyTuple {
  Single: number;
  Double: number;
  'Extra Person': number;
  'Extra Child': number;
}

interface TierRateSet {
  EP: OccupancyTuple;
  CP: OccupancyTuple;
}

/**
 * Per-channel baseline rate tables (tiers 0..2), calibrated to real channel pricing:
 * - Direct: rack / walk-in baseline
 * - OTA: commission-inclusive markup
 * - Agent: contracted B2B travel-agent net rate
 * - BookingEngine: direct-web discounted rate
 * - Meta: metasearch parity / slight markup
 * - OTA-B2B: wholesale net rate
 */
const CHANNEL_TIER_RATES: Record<RateSalesChannel, [TierRateSet, TierRateSet, TierRateSet]> = {
  Direct: [
    {
      EP: { Single: 3500, Double: 3700, 'Extra Person': 900, 'Extra Child': 900 },
      CP: { Single: 3600, Double: 3900, 'Extra Person': 900, 'Extra Child': 900 },
    },
    {
      EP: { Single: 4000, Double: 4200, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4300, Double: 4400, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
    {
      EP: { Single: 4000, Double: 4100, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4200, Double: 4400, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
  ],
  OTA: [
    {
      EP: { Single: 4100, Double: 4300, 'Extra Person': 700, 'Extra Child': 700 },
      CP: { Single: 4200, Double: 4700, 'Extra Person': 700, 'Extra Child': 700 },
    },
    {
      EP: { Single: 4400, Double: 4600, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4700, Double: 4800, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
    {
      EP: { Single: 4400, Double: 4500, 'Extra Person': 900, 'Extra Child': 900 },
      CP: { Single: 4600, Double: 4700, 'Extra Person': 900, 'Extra Child': 900 },
    },
  ],
  Agent: [
    {
      EP: { Single: 3200, Double: 3400, 'Extra Person': 800, 'Extra Child': 600 },
      CP: { Single: 3400, Double: 3600, 'Extra Person': 800, 'Extra Child': 600 },
    },
    {
      EP: { Single: 3600, Double: 3800, 'Extra Person': 900, 'Extra Child': 700 },
      CP: { Single: 3900, Double: 4000, 'Extra Person': 900, 'Extra Child': 700 },
    },
    {
      EP: { Single: 3500, Double: 3700, 'Extra Person': 900, 'Extra Child': 700 },
      CP: { Single: 3800, Double: 3900, 'Extra Person': 900, 'Extra Child': 700 },
    },
  ],
  BookingEngine: [
    {
      EP: { Single: 2800, Double: 3000, 'Extra Person': 800, 'Extra Child': 500 },
      CP: { Single: 3000, Double: 3200, 'Extra Person': 800, 'Extra Child': 600 },
    },
    {
      EP: { Single: 3000, Double: 3200, 'Extra Person': 800, 'Extra Child': 500 },
      CP: { Single: 3200, Double: 3400, 'Extra Person': 800, 'Extra Child': 600 },
    },
    {
      EP: { Single: 2900, Double: 3100, 'Extra Person': 800, 'Extra Child': 500 },
      CP: { Single: 3100, Double: 3300, 'Extra Person': 800, 'Extra Child': 600 },
    },
  ],
  Meta: [
    {
      EP: { Single: 3900, Double: 4100, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4000, Double: 4300, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
    {
      EP: { Single: 4000, Double: 4200, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4300, Double: 4400, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
    {
      EP: { Single: 4000, Double: 4100, 'Extra Person': 1000, 'Extra Child': 1000 },
      CP: { Single: 4200, Double: 4400, 'Extra Person': 1000, 'Extra Child': 1000 },
    },
  ],
  'OTA-B2B': [
    {
      EP: { Single: 3000, Double: 3200, 'Extra Person': 750, 'Extra Child': 500 },
      CP: { Single: 3100, Double: 3400, 'Extra Person': 750, 'Extra Child': 500 },
    },
    {
      EP: { Single: 3400, Double: 3600, 'Extra Person': 850, 'Extra Child': 600 },
      CP: { Single: 3600, Double: 3800, 'Extra Person': 850, 'Extra Child': 600 },
    },
    {
      EP: { Single: 3300, Double: 3500, 'Extra Person': 800, 'Extra Child': 600 },
      CP: { Single: 3500, Double: 3700, 'Extra Person': 800, 'Extra Child': 600 },
    },
  ],
};

const EXTRA_MEAL_STEPS = ['MAP', 'AP', 'MAPAI', 'APAI'];
const STANDARD_OCCUPANCIES: RateOccupancy[] = ['Single', 'Double', 'Extra Person', 'Extra Child'];
const DORM_OCCUPANCIES: RateOccupancy[] = ['Single', 'Extra Person', 'Extra Child'];

function roundToFifty(value: number): number {
  return Math.max(0, Math.round(value / 50) * 50);
}

function applyAdjustment(amount: number, adjustmentPct: number): number {
  if (adjustmentPct === 0) return amount;
  return roundToFifty(amount * (1 + adjustmentPct / 100));
}

function buildCategoryRates(
  room: RoomDetails,
  categoryIndex: number,
  channel: RateSalesChannel,
  adjustmentPct: number,
): ChannelCategoryRates {
  // A category with no meal plan has one price row under an empty code, as on the server.
  const mealPlans = room.mealPlans?.length ? room.mealPlans : [''];
  const isDorm = /dorm/i.test(room.name);
  const occupancies = isDorm ? DORM_OCCUPANCIES : STANDARD_OCCUPANCIES;
  const tiers = CHANNEL_TIER_RATES[channel];
  const baseTier = tiers[Math.min(categoryIndex, tiers.length - 1)]!;
  const extraTierStep = Math.max(0, categoryIndex - (tiers.length - 1)) * 400;

  return {
    categoryId: room.id,
    categoryName: room.name,
    mealPlans: mealPlans.map((mealPlan) => ({
      mealPlan,
      rates: occupancies.map((occupancy) => {
        if (isDorm) {
          const dormAmount = occupancy === 'Extra Child' ? 400 : 800;
          return { occupancy, allDays: applyAdjustment(dormAmount, adjustmentPct) };
        }

        const extraMealIndex = EXTRA_MEAL_STEPS.indexOf(mealPlan);
        const tuple = mealPlan === 'EP' ? baseTier.EP : baseTier.CP;
        const mealAddon = extraMealIndex >= 0 && (occupancy === 'Single' || occupancy === 'Double')
          ? (extraMealIndex + 1) * 300
          : 0;
        const tierAddon = occupancy === 'Single' || occupancy === 'Double' ? extraTierStep : 0;

        return {
          occupancy,
          allDays: applyAdjustment(tuple[occupancy] + mealAddon + tierAddon, adjustmentPct),
        };
      }),
    })),
  };
}

/**
 * In-memory backend store keyed by `${propertyId}|${planId}|${channel}`.
 * Ready to swap directly to `request<PlanChannelRatesResponse>(...)` once the backend rates endpoints are added.
 */
const channelRatesStore = new Map<string, PlanChannelRatesResponse>();
const packagesStore = new Map<string, RatePackage[]>();
const plannerStore = new Map<string, PlannerYearResponse>();
const plansStore = new Map<string, RatePlanRecord[]>();

const DEMO_DEFAULT_PLANS: RatePlanRecord[] = [
  {
    id: 'peak',
    // palette-allow: demo BAR plan colour swatch matching backend default
    color: '#dc2626',
    code: 'PEAK',
    name: 'Peak',
    roomTypes: ['All room types'],
    channels: [],
    isDefault: true,
    status: 'Active',
    description: 'Default Best Available Rate for peak season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: 0,
  },
  {
    id: 'off-season',
    // palette-allow: demo BAR plan colour swatch matching backend default
    color: '#eab308',
    code: 'OFF',
    name: 'Off Season',
    roomTypes: ['All room types'],
    channels: [],
    status: 'Active',
    description: 'Best Available Rate for off-season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: -15,
  },
  {
    id: 'mid-season',
    // palette-allow: demo BAR plan colour swatch matching backend default
    color: '#16a34a',
    code: 'MID',
    name: 'Mid Season',
    roomTypes: ['All room types'],
    channels: [],
    status: 'Active',
    description: 'Best Available Rate for mid-season dates.',
    mealPlan: 'Room only',
    cancellationPolicy: 'Free cancellation up to 24 hours',
    adjustmentPct: -5,
  },
];

/** The default passes to the next plan in the list that is active, starting over at the end, and stays there, as on the server. */
function withDefault(plans: RatePlanRecord[]): RatePlanRecord[] {
  const at = Math.max(0, plans.findIndex((plan) => plan.isDefault));
  const current = [...plans.slice(at), ...plans.slice(0, at)].find((plan) => plan.status === 'Active');
  return plans.map((plan) => ({ ...plan, isDefault: plan.id === current?.id }));
}

function plannerStoreKey(propertyId: string, year: number, mode: PlannerMode): string {
  return `${propertyId}|${year}|${mode}`;
}

function seedYearPlanner(
  propertyId: string,
  year: number,
  mode: PlannerMode,
  availableIds: string[],
  defaultId: string | undefined,
): PlannerYearResponse {
  const assignments: Record<string, string> = {};
  const occupancyPct: Record<string, number> = {};
  const primaryId = defaultId ?? availableIds[0];
  const secondaryId = availableIds.find((id) => id !== primaryId && id.includes('mid')) ?? availableIds[2] ?? availableIds[1];
  const tertiaryId = availableIds.find((id) => id !== primaryId && id !== secondaryId) ?? availableIds[1];

  for (let month = 0; month < 12; month += 1) {
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(Date.UTC(year, month, day));
      const iso = date.toISOString().slice(0, 10);
      const dow = date.getUTCDay(); // 0 = Sun, 6 = Sat
      const hash = (month * 31 + day * 7) % 5;
      occupancyPct[iso] = [50, 60, 70, 80, 90][hash] ?? 70;

      if (mode === 'bar' && primaryId) {
        // Seed realistic seasonal blocks matching BAR plans (default Peak, Mid Season blocks, occasional Off Season).
        if (secondaryId && ((month === 0 && day >= 4 && day <= 6)
          || (month === 1 && (day === 15 || (day >= 16 && day <= 18)))
          || (month === 2 && day >= 1 && day <= 10)
          || (month === 3 && day >= 12 && day <= 16)
          || (month === 5 && (day === 4 || day === 7 || day === 13 || day === 14))
          || (month === 7 && day >= 10 && day <= 15)
          || (month === 9 && day >= 5 && day <= 9))) {
          assignments[iso] = secondaryId;
        } else if (tertiaryId && ((month === 5 && day === 18)
          || (month === 6 && day >= 14 && day <= 18)
          || (month === 8 && (dow === 2 || dow === 3) && day <= 16))) {
          assignments[iso] = tertiaryId;
        } else {
          assignments[iso] = primaryId;
        }
      }
    }
  }

  return {
    propertyId,
    year,
    mode,
    assignments,
    occupancyPct,
    updatedAt: new Date().toISOString(),
  };
}

function derivePackageType(input: Pick<RatePackageInput, 'prorata' | 'losLinked'>): string {
  if (input.prorata && input.losLinked) return 'Prorata · LOS Linked';
  if (input.prorata) return 'Prorata';
  if (input.losLinked) return 'LOS Linked';
  return 'Standard';
}

function clonePackage(pkg: RatePackage): RatePackage {
  return {
    ...pkg,
    categorySelections: Object.fromEntries(
      Object.entries(pkg.categorySelections).map(([id, sel]) => [
        id,
        { mealPlans: [...sel.mealPlans], occupancies: [...sel.occupancies] },
      ]),
    ),
    conditions: {
      cutOffDays: { ...pkg.conditions.cutOffDays },
      lastMinute: { ...pkg.conditions.lastMinute },
      maxBookings: { ...pkg.conditions.maxBookings },
      checkInRange: { ...pkg.conditions.checkInRange },
      checkOutRange: { ...pkg.conditions.checkOutRange },
      stayDaysOfWeek: { ...pkg.conditions.stayDaysOfWeek, days: [...pkg.conditions.stayDaysOfWeek.days] },
      applicableOnPayAtHotel: pkg.conditions.applicableOnPayAtHotel,
    },
  };
}

function storeKey(propertyId: string, planId: string, channel: RateSalesChannel): string {
  return `${propertyId}|${planId}|${channel}`;
}

function cloneResponse(response: PlanChannelRatesResponse): PlanChannelRatesResponse {
  return {
    ...response,
    categories: response.categories.map((category) => ({
      ...category,
      mealPlans: category.mealPlans.map((meal) => ({
        ...meal,
        rates: meal.rates.map((rate) => ({
          ...rate,
          ...(rate.dayWise ? { dayWise: { ...rate.dayWise } } : {}),
        })),
      })),
    })),
  };
}

export const rateManagementApi = {
  async listPlans(propertyId: string): Promise<RatePlanRecord[]> {
    if (isServerProperty(propertyId)) {
      return request<RatePlanRecord[]>(`/properties/${propertyId}/rates/plans`);
    }
    const plans = plansStore.get(propertyId) ?? DEMO_DEFAULT_PLANS;
    return plans.map((item) => ({ ...item, channels: [...item.channels], roomTypes: [...item.roomTypes] }));
  },

  /** The plans a new booking can be sold at beside the price of the day. */
  async offeredPlans(propertyId: string): Promise<Array<{ id: string; name: string; refundable: boolean }>> {
    if (isServerProperty(propertyId)) return request(`/properties/${propertyId}/rates/plans/offered`);
    return (await rateManagementApi.listPlans(propertyId))
      .filter((plan) => plan.status === 'Active' && plan.deskOffer)
      .map(({ id, name, refundable = true }) => ({ id, name, refundable }));
  },

  async createPlan(propertyId: string, { copyFromId, changePct, ...input }: RatePlanInput): Promise<RatePlanRecord> {
    if (isServerProperty(propertyId)) {
      return request<RatePlanRecord>(`/properties/${propertyId}/rates/plans`, { ...input, copyFromId, changePct }, 'POST');
    }
    const current = await rateManagementApi.listPlans(propertyId);
    const source = current.find((item) => item.id === copyFromId);
    if (!source) throw new Error('The plan to copy prices from was not found.');
    const id = `plan-${Date.now()}`;
    const adjustmentPct = Math.round(((1 + source.adjustmentPct / 100) * (1 + changePct / 100) - 1) * 100);
    plansStore.set(propertyId, withDefault([...current, { ...source, ...input, id, code: id, isDefault: false, status: 'Active', adjustmentPct }]));
    return (await rateManagementApi.listPlans(propertyId)).find((item) => item.id === id)!;
  },

  async updatePlan(propertyId: string, planId: string, patch: RatePlanUpdateInput): Promise<RatePlanRecord> {
    if (isServerProperty(propertyId)) {
      return request<RatePlanRecord>(`/properties/${propertyId}/rates/plans/${planId}`, patch, 'PATCH');
    }
    const current = await rateManagementApi.listPlans(propertyId);
    plansStore.set(propertyId, withDefault(current.map((item) => (item.id === planId ? { ...item, ...patch } : item))));
    const match = (await rateManagementApi.listPlans(propertyId)).find((item) => item.id === planId);
    if (!match) throw new Error('Rate plan not found.');
    return match;
  },

  /**
   * Loads the rate matrix for a plan + sales channel from pms-backend (or demo fallback).
   */
  async getPlanChannelRates(
    propertyId: string,
    planId: string,
    channel: RateSalesChannel,
    adjustmentPct = 0,
  ): Promise<PlanChannelRatesResponse> {
    if (isServerProperty(propertyId)) {
      return request<PlanChannelRatesResponse>(
        `/properties/${propertyId}/rates/plans/${planId}/channels/${encodeURIComponent(channel)}`,
      );
    }
    const key = storeKey(propertyId, planId, channel);
    const rooms = await roomListingApi.list(propertyId);
    const existing = channelRatesStore.get(key);

    if (existing) {
      const existingById = new Map(existing.categories.map((cat) => [cat.categoryId, cat]));
      const reconciled: PlanChannelRatesResponse = {
        ...existing,
        categories: rooms.map((room, index) => {
          const saved = existingById.get(room.id);
          return saved
            ? { ...saved, categoryName: room.name }
            : buildCategoryRates(room, index, channel, adjustmentPct);
        }),
      };
      channelRatesStore.set(key, reconciled);
      return cloneResponse(reconciled);
    }

    const seeded: PlanChannelRatesResponse = {
      propertyId,
      planId,
      channel,
      currency: 'INR',
      updatedAt: new Date().toISOString(),
      categories: rooms.map((room, index) => buildCategoryRates(room, index, channel, adjustmentPct)),
    };
    channelRatesStore.set(key, seeded);
    return cloneResponse(seeded);
  },

  /**
   * Saves updated rates for a plan + sales channel and returns the persisted payload.
   */
  async savePlanChannelRates(
    propertyId: string,
    planId: string,
    channel: RateSalesChannel,
    categories: ChannelCategoryRates[],
  ): Promise<PlanChannelRatesResponse> {
    if (isServerProperty(propertyId)) {
      return request<PlanChannelRatesResponse>(
        `/properties/${propertyId}/rates/plans/${planId}/channels/${encodeURIComponent(channel)}`,
        { categories },
        'PUT',
      );
    }
    const key = storeKey(propertyId, planId, channel);
    const saved: PlanChannelRatesResponse = {
      propertyId,
      planId,
      channel,
      currency: 'INR',
      updatedAt: new Date().toISOString(),
      categories,
    };
    channelRatesStore.set(key, cloneResponse(saved));
    return cloneResponse(saved);
  },

  async listPackages(propertyId: string): Promise<RatePackage[]> {
    if (isServerProperty(propertyId)) {
      return request<RatePackage[]>(`/properties/${propertyId}/rates/packages`);
    }
    const items = packagesStore.get(propertyId) ?? [];
    return items.map(clonePackage);
  },

  async createPackage(propertyId: string, input: RatePackageInput): Promise<RatePackage> {
    if (isServerProperty(propertyId)) {
      return request<RatePackage>(`/properties/${propertyId}/rates/packages`, input, 'POST');
    }
    const now = new Date().toISOString();
    const created: RatePackage = {
      ...input,
      id: `pkg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      propertyId,
      packageType: derivePackageType(input),
      createdAt: now,
      updatedAt: now,
    };
    const existing = packagesStore.get(propertyId) ?? [];
    packagesStore.set(propertyId, [clonePackage(created), ...existing]);
    return clonePackage(created);
  },

  async updatePackage(propertyId: string, packageId: string, input: RatePackageInput): Promise<RatePackage> {
    if (isServerProperty(propertyId)) {
      return request<RatePackage>(`/properties/${propertyId}/rates/packages/${packageId}`, input, 'PATCH');
    }
    const existing = packagesStore.get(propertyId) ?? [];
    const current = existing.find((item) => item.id === packageId);
    const now = new Date().toISOString();
    const updated: RatePackage = {
      ...input,
      id: packageId,
      propertyId,
      packageType: derivePackageType(input),
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    };
    packagesStore.set(
      propertyId,
      existing.map((item) => (item.id === packageId ? clonePackage(updated) : item)),
    );
    return clonePackage(updated);
  },

  async deletePackage(propertyId: string, packageId: string): Promise<void> {
    if (isServerProperty(propertyId)) {
      await request<void>(`/properties/${propertyId}/rates/packages/${packageId}`, undefined, 'DELETE');
      return;
    }
    const existing = packagesStore.get(propertyId) ?? [];
    packagesStore.set(propertyId, existing.filter((item) => item.id !== packageId));
  },

  async getPlannerAssignments(
    propertyId: string,
    year: number,
    mode: PlannerMode,
    availableIds: string[],
    defaultId?: string,
  ): Promise<PlannerYearResponse> {
    if (isServerProperty(propertyId)) {
      return request<PlannerYearResponse>(
        `/properties/${propertyId}/rates/planner?year=${year}&mode=${encodeURIComponent(mode)}`,
      );
    }
    const key = plannerStoreKey(propertyId, year, mode);
    const existing = plannerStore.get(key);
    if (existing) {
      return {
        ...existing,
        assignments: { ...existing.assignments },
        occupancyPct: { ...existing.occupancyPct },
      };
    }
    const seeded = seedYearPlanner(propertyId, year, mode, availableIds, defaultId);
    plannerStore.set(key, seeded);
    return {
      ...seeded,
      assignments: { ...seeded.assignments },
      occupancyPct: { ...seeded.occupancyPct },
    };
  },

  async savePlannerAssignments(
    propertyId: string,
    year: number,
    mode: PlannerMode,
    assignments: Record<string, string>,
  ): Promise<PlannerYearResponse> {
    if (isServerProperty(propertyId)) {
      return request<PlannerYearResponse>(
        `/properties/${propertyId}/rates/planner`,
        { year, mode, assignments },
        'PUT',
      );
    }
    const key = plannerStoreKey(propertyId, year, mode);
    const existing = plannerStore.get(key);
    const saved: PlannerYearResponse = {
      propertyId,
      year,
      mode,
      assignments: { ...assignments },
      occupancyPct: existing ? { ...existing.occupancyPct } : {},
      updatedAt: new Date().toISOString(),
    };
    plannerStore.set(key, saved);
    return {
      ...saved,
      assignments: { ...saved.assignments },
      occupancyPct: { ...saved.occupancyPct },
    };
  },

  async quoteStay(propertyId: string, input: StayQuoteRequest): Promise<StayQuoteResponse> {
    if (isServerProperty(propertyId)) {
      return request<StayQuoteResponse>(`/properties/${propertyId}/rates/quote`, input, 'POST');
    }

    const start = new Date(`${input.checkIn}T00:00:00.000Z`);
    const end = new Date(`${input.checkOut}T00:00:00.000Z`);
    const stayDates: string[] = [];
    const cursor = new Date(start);
    while (!Number.isNaN(cursor.getTime()) && cursor < end && stayDates.length < 90) {
      stayDates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (stayDates.length === 0) stayDates.push(input.checkIn);

    // A plan that is switched off prices nothing: its nights fall back to the default plan.
    const plans = (await rateManagementApi.listPlans(propertyId)).filter((p) => p.status === 'Active');
    const planById = new Map(plans.map((p) => [p.id, p]));
    const defaultPlan = plans.find((p) => p.isDefault);
    const availableIds = plans.map((p) => p.id);

    const years = Array.from(new Set(stayDates.map((iso) => Number(iso.slice(0, 4)))));
    const planners = await Promise.all(
      years.map((year) => rateManagementApi.getPlannerAssignments(propertyId, year, 'bar', availableIds, defaultPlan?.id)),
    );
    const assignmentsByDate: Record<string, string> = {};
    for (const planner of planners) Object.assign(assignmentsByDate, planner.assignments);

    const neededPlanIds = new Set<string>(input.rooms.flatMap((room) => (room.planId && planById.has(room.planId) ? [room.planId] : [])));
    for (const iso of stayDates) {
      const assigned = assignmentsByDate[iso];
      const resolvedId = (assigned && planById.has(assigned)) ? assigned : defaultPlan?.id;
      if (resolvedId) neededPlanIds.add(resolvedId);
    }

    const ratesByPlan = new Map<string, ChannelCategoryRates[]>();
    await Promise.all(
      Array.from(neededPlanIds).map(async (planId) => {
        const plan = planById.get(planId);
        const res = await rateManagementApi.getPlanChannelRates(propertyId, planId, input.channel, plan?.adjustmentPct ?? 0);
        ratesByPlan.set(planId, res.categories);
      }),
    );

    const dayNames: RateWeekDay[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const resolveValue = (rates: ChannelOccupancyRate[], occ: RateOccupancy, day: RateWeekDay) => {
      const row = rates.find((r) => r.occupancy === occ);
      return row ? (row.dayWise?.[day] ?? row.allDays) : undefined;
    };

    const rooms: StayRoomQuote[] = input.rooms.map((roomReq) => {
      const mealPlan = (roomReq.mealPlan || 'EP').toUpperCase();
      const adults = Math.max(1, roomReq.adults);
      const children = Math.max(0, roomReq.children);

      const nights: StayNightQuote[] = stayDates.map((iso) => {
        const assigned = assignmentsByDate[iso];
        const plan = (roomReq.planId ? planById.get(roomReq.planId) : undefined) ?? (assigned ? planById.get(assigned) : undefined) ?? defaultPlan;
        const planId = plan?.id ?? '';
        const planName = plan?.name ?? 'Best Available Rates';
        const planColor = plan?.color ?? '';
        const weekDay = dayNames[new Date(`${iso}T00:00:00.000Z`).getUTCDay()] ?? 'Mon';
        const categories = planId ? (ratesByPlan.get(planId) ?? []) : [];
        const category = categories.find((c) => c.categoryId === roomReq.roomTypeId);
        const meal = category?.mealPlans.find((m) => m.mealPlan.toUpperCase() === mealPlan)
          // A room type that sells no meal plans has one price, which is the room-only price.
          ?? (mealPlan === 'EP' ? category?.mealPlans.find((m) => m.mealPlan === '') : undefined)
          ?? (roomReq.mealPlan ? undefined : category?.mealPlans[0]);

        let rate = 0;
        if (meal) {
          const single = resolveValue(meal.rates, 'Single', weekDay) ?? 0;
          const dbl = resolveValue(meal.rates, 'Double', weekDay);
          const extraPerson = resolveValue(meal.rates, 'Extra Person', weekDay) ?? 0;
          const extraChild = resolveValue(meal.rates, 'Extra Child', weekDay) ?? 0;
          if (adults <= 1) rate = single;
          else if (dbl !== undefined) rate = dbl + Math.max(0, adults - 2) * extraPerson;
          else rate = single + Math.max(0, adults - 1) * extraPerson;
          rate += children * extraChild;
        }
        return { date: iso, planId, planName, planColor, rate };
      });

      const hasRate = nights.every((n) => n.rate > 0);
      const total = hasRate ? nights.reduce((sum, n) => sum + n.rate, 0) : 0;
      const averageNightlyRate = nights.length > 0 ? Math.round((total / nights.length) * 100) / 100 : 0;
      return {
        roomTypeId: roomReq.roomTypeId,
        mealPlan,
        adults,
        children,
        hasRate,
        total,
        averageNightlyRate,
        nights,
      };
    });

    return {
      propertyId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      channel: input.channel,
      nightsCount: stayDates.length,
      rooms,
    };
  },
};
