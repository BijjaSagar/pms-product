import { request } from './http';
import { requireActivePropertyId } from './propertyAccess';
import { rememberBooking, type ServerReservation } from './reservationApi';

/** The desk's working screens. They read the server directly: only hotels kept there have them. */

export type Guarantee = 'ADVANCE' | 'COMPANY' | 'CHANNEL' | 'NONE';
export type BookingKind = 'BOOKING' | 'HOLD' | 'WAITLIST' | 'QUOTE';
export interface Terms { cancel: string; late: string; noShow: string; freeUntil: string | null }
export interface Housekeeping { name: string; ready: boolean }

export type BookingRoom = ServerReservation['rooms'][number] & {
  /** The desk picked the room; otherwise the system only keeps one of the type. */
  roomChosen: boolean;
  /** The room is promised to the guest. */
  roomLocked: boolean;
  housekeeping?: Housekeeping | null;
};
export interface Booking extends Omit<ServerReservation, 'rooms' | 'balance' | 'releaseAt'> {
  /** Changes with every change; sent back so nobody overwrites someone else's work. */
  version: string;
  guestPhone: string | null; guestEmail: string | null; guestNationality: string | null;
  guarantee: Guarantee | null; advanceDue: string | null; advanceDueBy: string | null;
  releaseAt: string | null; holdExtended: boolean;
  terms: (Terms & { told: { by: string; at: string } | null }) | null;
  visitReason: string | null; bookerName: string | null;
  paid: string; balance: string;
  checkedInAt: string | null; checkedOutAt: string | null;
  rooms: BookingRoom[];
}

export interface DeskToday {
  date: string;
  arrivals: Booking[]; departures: Booking[]; inHouse: Booking[];
  overdue: Array<Booking & { nightsOver: number }>;
  holds: Booking[]; holdsEndingToday: Booking[]; waitlist: Booking[];
  roomsFree: number; rooms: number;
}

export interface Offer {
  typeId: string; key: string; planId: string | null; planName: string; mealPlan: string; mealName: string; refundable: boolean;
  nightly: string; roomTotal: string; tax: string; taxPercent: number; total: string;
  advance: string; advanceText: string; advanceRule: string; terms: Terms;
}
export interface OfferType {
  id: string; name: string; free: number; rooms: number; sleeps: number; maxAdults: number; description: string | null;
  tooSmall: string | null; full: string | null; offers: Offer[];
}
export interface Offers {
  nights: number; hold: { usual: string; latest: string }; releaseTime: string; quoteDays: number; priceFloorPercent: number;
  roomSlabs: Array<{ upTo: number | null; ratePercent: number }>;
  types: OfferType[];
}
export interface OffersQuery { checkIn: string; checkOut: string; adults: number; children: number; rooms: number; source?: string }

export interface Pipeline {
  holds: Array<Booking & { latestEnd: string }>;
  waitlist: Array<Booking & { roomFree: boolean }>;
  quotes: Array<Booking & { roomFree: boolean }>;
}

export interface RoomOption {
  number: string; typeId: string; floor: number; clean: boolean; housekeeping: Housekeeping;
  occupied: boolean; problem: string | null; freeUntil: string | null;
}
export type Arrival = Omit<Booking, 'rooms'> & { rooms: Array<BookingRoom & { choices: RoomOption[] }> };
export interface ArrivalRooms { date: string; arrivals: Arrival[] }

export interface DeskPayment { amount: number; method: string; reference?: string; idempotencyKey?: string }
export interface NewBooking {
  kind: BookingKind; guestId: string; checkIn: string; checkOut: string;
  rooms: Array<{ roomCategoryId: string; roomNumber?: string; adults: number; children: number; nightlyRate: number; ratePlan: string; mealPlan: string }>;
  bookingSource: string; bookingMode?: string; referenceId?: string; checkInTime?: string; ratePlanId?: string | null;
  guarantee?: Guarantee; holdUntil?: string; termsTold?: boolean; visitReason?: string; bookerName?: string;
  specialRequests?: string; internalNotes?: string;
  billing?: { billToCompany: boolean; companyName?: string; companyGst?: string; roomBillTo?: string; extrasBillTo?: string };
  advancePayments?: DeskPayment[]; overrideReason?: string; idempotencyKey: string;
}
export interface ConfirmBooking {
  kind: 'BOOKING' | 'HOLD'; guarantee?: Guarantee; payment?: DeskPayment; holdUntil?: string;
  referenceId?: string; companyName?: string; companyGst?: string; termsTold?: boolean; overrideReason?: string;
}

export interface DeskGuest {
  id: string; name: string; email: string | null; phone: string | null; nationality: string | null; companyName: string | null;
  preferences: string | null; blockedReason: string | null; pastStays: number | null;
}

const property = () => `/properties/${requireActivePropertyId()}`;
const booking = (id: string) => `${property()}/reservations/${id}`;
/** Waitlist entries and quotes are left out of the store's bookings by the list itself, not here: the cancel dialog needs them. */
const remember = <T extends object>(row: T): T => {
  rememberBooking(row as unknown as ServerReservation);
  return row;
};
const rememberAll = (rows: object[]) => rows.forEach(remember);

export const deskApi = {
  today: async (): Promise<DeskToday> => {
    const day = await request<DeskToday>(`${property()}/desk/today`);
    rememberAll([...day.arrivals, ...day.inHouse, ...day.holds, ...day.waitlist]);
    return day;
  },
  offers: ({ source, ...query }: OffersQuery) =>
    request<Offers>(`${property()}/desk/offers?${new URLSearchParams({ ...Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)])), ...(source ? { source } : {}) })}`),
  pipeline: async (): Promise<Pipeline> => {
    const lists = await request<Pipeline>(`${property()}/desk/holds`);
    rememberAll([...lists.holds, ...lists.waitlist, ...lists.quotes]);
    return lists;
  },
  arrivalRooms: async (date: string): Promise<ArrivalRooms> => request<ArrivalRooms>(`${property()}/desk/arrival-rooms?date=${date}`),
  chooseAll: (date: string) => request<ArrivalRooms & { chosen: number; changed: number; left: number }>(`${property()}/desk/arrival-rooms?date=${date}`, {}),
  get: async (id: string) => remember(await request<Booking>(booking(id))),
  create: async (body: NewBooking) => remember(await request<Booking>(`${property()}/reservations`, body)),
  confirm: async (id: string, body: ConfirmBooking) => remember(await request<Booking>(`${booking(id)}/confirm`, body)),
  extendHold: async (id: string, until: string, overrideReason?: string) =>
    remember(await request<Booking>(`${booking(id)}/extend-hold`, { until, ...(overrideReason ? { overrideReason } : {}) })),
  comingLate: async (id: string, arrivalTime: string) => remember(await request<Booking>(`${booking(id)}/coming-late`, { arrivalTime })),
  chooseRoom: async (id: string, lineId: string, body: { roomNumber: string; lock?: boolean; overrideReason?: string }) =>
    remember(await request<Booking>(`${booking(id)}/rooms/${lineId}`, body, 'PUT')),
  change: async (row: Pick<Booking, 'id' | 'version'>, changes: Record<string, unknown>) =>
    remember(await request<Booking>(booking(row.id), { ...changes, ifVersion: row.version }, 'PATCH')),
  pay: async (id: string, payment: DeskPayment) => remember(await request<Booking>(`${booking(id)}/payments`, payment)),
  guests: (search: string) => request<DeskGuest[]>(`${property()}/guests?${new URLSearchParams({ search, limit: '8' })}`),
  addGuest: (guest: { name: string; phone: string | null; email: string | null; nationality: string | null }) => request<DeskGuest>(`${property()}/guests`, guest),
  updateGuest: (id: string, changes: Record<string, string | null>) => request<DeskGuest>(`${property()}/guests/${id}`, changes, 'PATCH'),
};
