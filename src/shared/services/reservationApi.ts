import { store } from '../mocks/store';
import { request } from './http';
import { requireActivePropertyId, settingsFor } from './propertyAccess';
import { isServerProperty } from './serverProperty';
import { recordActivity } from './session';
import type { PageResult } from '../types/index';

export interface ReservationRoomRow {
  id: string; roomTypeId: string; roomId?: string | null; roomNumber?: string | null;
  roomTypeName?: string | null;
  /** What the data layer calls the room offering; the adapter copies them to roomTypeId / roomTypeName. */
  roomListingId?: string; roomListingName?: string | null; nightlyRate: string; ratePlanName?: string | null;
  baseRate?: string; subtotal?: string; taxAmount?: string;
  /** The tax rate a saved line was priced with. */
  taxRate?: number | null;
  adults?: number; children?: number; infants?: number; mealPlanName?: string | null; billingRoute?: string | null;
  occupants?: Array<{ id: string; name: string; role: string }>;
}
export interface ReservationChargeRow {
  id: string; outletId: string; outletName: string; description: string; quantity: string;
  unitAmount: string; taxAmount: string; totalAmount: string; billingRoute: string;
  roomLineId?: string | null; roomNumber?: string | null; postToFolio: boolean;
  taxRate?: number | null;
}
export interface ReservationBillingPreferencesRow {
  roomBillTo: string; extrasBillTo: string; billToCompany: boolean; noPost: boolean;
  companyName?: string | null; companyGst?: string | null; payAtHotel?: boolean;
}
export interface ReservationPendingPaymentRow {
  amount: string; method: string; reference?: string | null; recordedAt?: string;
}
export interface ReservationRow {
  id: string; bookingCode: string; externalReferenceId?: string | null; status: string; source?: string; checkInDate: string; checkOutDate: string;
  nights?: number; adults: number; children: number; infants?: number; currencyCode?: string; totalAmount?: string; primaryGuestId?: string;
  nightlyRate?: string; internalNotes?: string | null;
  subtotal?: string; taxTotal?: string; specialRequests?: string | null; guest?: { id: string; name?: string; firstName?: string; lastName?: string } | null;
  guestName?: string | null; roomNumber?: string | null; roomSummary?: string | null; roomTypeName?: string | null; roomTypeId?: string;
  roomLines?: ReservationRoomRow[]; pendingCharges?: ReservationChargeRow[]; pendingPayments?: ReservationPendingPaymentRow[]; billingPreferences?: ReservationBillingPreferencesRow;
  discountAmount?: string; paid?: number; paidAmount?: string;
  sourceType?: string | null; sourceContactNumber?: string | null; bookingCategory?: string | null;
  checkInTime?: string | null; checkOutTime?: string | null;
  version?: number; createdAt?: string; cancellationPenaltyAmount?: string | null;
  bookingType?: string | null; samePlan?: boolean; ratePlan?: string | null; mealPlan?: string | null; paymentNotes?: string | null;
}
/** The settings a booking depends on. */
export interface ReservationOptions {
  numbering: { reservationPrefix: string | null };
  bookingRules: { allowZeroRateBookings: boolean; daysBetweenCheckInCheckOut: number; moveCheckInCheckOutBooking: boolean };
  mealPlans: Array<{ displayOrder: number; code: string; displayName: string; shortDisplayName: string }>;
  cancellationRules: Array<{ id: string; startDate: string; endDate: string; daysFromCheckin: number; penaltyPercent: string }>;
  terms: { inclusions: string | null; bookingTerms: string | null; checkInTerms: string | null };
}
/** Narrow a reservation list to stays arriving or leaving in a date range (YYYY-MM-DD, both ends included). */
export interface ReservationDateFilters { checkInFrom?: string; checkInTo?: string; checkOutFrom?: string; checkOutTo?: string }

/** The details of a reservation a screen may change after booking, apart from its dates. */
const DETAIL_FIELDS = [
  'externalReferenceId', 'source', 'sourceType', 'sourceContactNumber', 'bookingCategory', 'checkInTime',
  'checkOutTime', 'specialRequests', 'internalNotes', 'billingPreferences',
  'bookingType', 'samePlan', 'ratePlan', 'mealPlan', 'paymentNotes',
] as const;

/** A booking as the reservations table returns it. */
interface ServerReservation {
  id: string; bookingCode: string; guestId: string; guestName: string; reservationType: string; bookingSource: string;
  bookingMode: string | null; bookingType: string; status: string;
  samePlan: boolean; ratePlan: string | null; mealPlan: string | null; paymentNotes: string | null; referenceId: string | null; sourceContactNumber: string | null;
  checkIn: string; checkOut: string; checkInTime: string | null; checkOutTime: string | null;
  adults: number; children: number; infants: number; roomTotal: string; extrasTotal: string; discountAmount: string;
  /** Rooms + extras - discount, before tax; `totalAmount` is that plus `taxTotal`. */
  subtotal: string; taxTotal: string;
  totalAmount: string; roomBillTo: string; extrasBillTo: string; billToCompany: boolean; noPost: boolean;
  companyName: string | null; companyGst: string | null; specialRequests: string | null; internalNotes: string | null;
  advancePayments: Array<{ amount: number; method: string; reference: string | null; recordedAt?: string }>; createdAt: string;
  extras?: Array<{
    outletId: string | null; outletName: string | null; description: string; quantity: number; unitAmount: number;
    billingRoute: string | null; roomIndex: number | null; totalAmount: string; taxRate?: number;
  }>;
  rooms: Array<{
    id: string; roomCategoryId: string | null; roomCategory: string | null; roomNumber: string | null; adults: number;
    children: number; infants: number; nightlyRate: string; ratePlan: string | null; mealPlan: string | null;
    billingRoute: string; occupants: Array<{ name: string; role: string }>; taxRate?: number | null;
  }>;
}

const nightsOf = (checkIn: string, checkOut: string) =>
  Math.max(1, Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000));

/** The booking as the screens read it, with the tax and total the server saved. */
function fromServerReservation(row: ServerReservation): ReservationRow {
  const [firstName, ...rest] = row.guestName.split(/\s+/);
  const lines = row.rooms.map((room): ReservationRoomRow => ({
    id: `rl-${row.id}-${room.id}`,
    roomTypeId: room.roomCategoryId ?? '',
    roomId: room.roomNumber ? `room-${room.roomNumber}` : null,
    roomNumber: room.roomNumber,
    roomTypeName: room.roomCategory,
    baseRate: room.nightlyRate,
    nightlyRate: room.nightlyRate,
    taxRate: room.taxRate,
    ratePlanName: room.ratePlan,
    adults: room.adults,
    children: room.children,
    infants: room.infants,
    mealPlanName: room.mealPlan,
    billingRoute: room.billingRoute,
    occupants: room.occupants.map((occupant, index) => ({ id: `${room.id}-${index}`, ...occupant })),
  }));
  const assigned = lines.filter((line) => line.roomNumber);
  return {
    id: row.id,
    bookingCode: row.bookingCode,
    externalReferenceId: row.referenceId,
    status: row.status,
    source: row.bookingSource,
    checkInDate: row.checkIn,
    checkOutDate: row.checkOut,
    nights: nightsOf(row.checkIn, row.checkOut),
    adults: row.adults,
    children: row.children,
    infants: row.infants,
    version: 0,
    createdAt: row.createdAt,
    sourceType: row.bookingMode,
    sourceContactNumber: row.sourceContactNumber,
    bookingCategory: row.reservationType,
    bookingType: row.bookingType,
    samePlan: row.samePlan,
    ratePlan: row.ratePlan,
    mealPlan: row.mealPlan,
    paymentNotes: row.paymentNotes,
    checkInTime: row.checkInTime,
    checkOutTime: row.checkOutTime,
    totalAmount: row.totalAmount,
    subtotal: row.subtotal,
    taxTotal: row.taxTotal,
    primaryGuestId: row.guestId,
    nightlyRate: lines[0]?.nightlyRate,
    internalNotes: row.internalNotes,
    specialRequests: row.specialRequests,
    guest: { id: row.guestId, name: row.guestName, firstName: firstName ?? row.guestName, lastName: rest.join(' ') },
    guestName: row.guestName,
    roomNumber: assigned[0]?.roomNumber ?? null,
    roomSummary: lines.map((line) => `${line.roomTypeName ?? 'Room'}${line.roomNumber ? ` · ${line.roomNumber}` : ' · Unassigned'}`).join(' + '),
    roomTypeId: lines[0]?.roomTypeId,
    roomTypeName: Array.from(new Set(lines.map((line) => line.roomTypeName ?? 'Room'))).join(' + '),
    roomLines: lines,
    pendingCharges: (row.extras ?? []).map((extra, index) => {
      const line = lines[(extra.roomIndex ?? 1) - 1] ?? lines[0];
      return {
        id: `charge-${row.id}-${index + 1}`,
        outletId: extra.outletId ?? '',
        outletName: extra.outletName ?? '',
        description: extra.description,
        quantity: String(extra.quantity),
        unitAmount: String(extra.unitAmount),
        taxAmount: '0.00',
        taxRate: extra.taxRate,
        totalAmount: extra.totalAmount,
        billingRoute: extra.billingRoute ?? row.extrasBillTo,
        roomLineId: line?.id ?? null,
        roomNumber: line?.roomNumber ?? null,
        postToFolio: !row.noPost && extra.billingRoute !== 'Direct Settlement',
      };
    }),
    pendingPayments: row.advancePayments.map((payment) => ({ amount: Number(payment.amount).toFixed(2), method: payment.method, reference: payment.reference, recordedAt: payment.recordedAt })),
    billingPreferences: {
      roomBillTo: row.roomBillTo, extrasBillTo: row.extrasBillTo, billToCompany: row.billToCompany, noPost: row.noPost,
      companyName: row.companyName, companyGst: row.companyGst,
    },
    discountAmount: row.discountAmount,
    paid: row.advancePayments.reduce((sum, payment) => sum + Number(payment.amount), 0),
  };
}

/** The form's detail fields, named as the reservations table names them. */
const SERVER_DETAIL_FIELDS: Record<string, string> = {
  checkInDate: 'checkIn', checkOutDate: 'checkOut', source: 'bookingSource', sourceType: 'bookingMode',
  sourceContactNumber: 'sourceContactNumber', externalReferenceId: 'referenceId', bookingCategory: 'reservationType',
  checkInTime: 'checkInTime', checkOutTime: 'checkOutTime', specialRequests: 'specialRequests',
  internalNotes: 'internalNotes', billingPreferences: 'billing',
};

/** Edits that change the rooms or the price, which the store re-prices; `primaryGuestId` names a different guest. */
const AMEND_FIELDS = ['roomLines', 'pendingCharges', 'discountAmount', 'primaryGuestId', 'guestName'] as const;

/** An edit from the booking form, named as the reservations table names it. */
function toServerUpdate(id: string, patch: Record<string, unknown>): Record<string, unknown> {
  const changes: Record<string, unknown> = Object.fromEntries(
    Object.entries(SERVER_DETAIL_FIELDS).filter(([key]) => patch[key] !== undefined).map(([key, name]) => [name, patch[key]]),
  );
  for (const key of ['bookingType', 'samePlan', 'ratePlan', 'mealPlan', 'paymentNotes', 'status'] as const) {
    if (patch[key] !== undefined) changes[key] = patch[key];
  }
  if (typeof patch.primaryGuestId === 'string') changes.guestId = patch.primaryGuestId;
  if (patch.discountAmount !== undefined) changes.discountAmount = Number(patch.discountAmount ?? 0);
  if (Array.isArray(patch.roomLines)) {
    // Lines copied from the table are `rl-<booking id>-<line id>`; any other id is a room added on this edit.
    const prefix = `rl-${id}-`;
    changes.rooms = (patch.roomLines as ReservationRoomRow[]).map((line) => ({
      id: line.id.startsWith(prefix) ? line.id.slice(prefix.length) : null,
      roomCategoryId: line.roomTypeId || null,
      roomNumber: line.roomNumber || null,
      adults: line.adults,
      children: line.children ?? 0,
      infants: line.infants ?? 0,
      nightlyRate: Number(line.nightlyRate),
      ratePlan: line.ratePlanName ?? null,
      mealPlan: line.mealPlanName ?? null,
      billingRoute: line.billingRoute ?? null,
      occupants: (line.occupants ?? []).map(({ name, role }) => ({ name, role })),
    }));
  }
  if (Array.isArray(patch.pendingCharges)) {
    const lines = (Array.isArray(patch.roomLines) ? patch.roomLines : []) as ReservationRoomRow[];
    changes.extras = (patch.pendingCharges as ReservationChargeRow[]).map((charge) => ({
      outletId: charge.outletId || null,
      outletName: charge.outletName || null,
      description: charge.description,
      quantity: Number(charge.quantity),
      unitAmount: Number(charge.unitAmount),
      billingRoute: charge.billingRoute || null,
      roomIndex: Math.max(1, lines.findIndex((line) => line.id === charge.roomLineId) + 1),
    }));
  }
  return changes;
}

const reservationPath = (propertyId: string, id: string) => `/properties/${propertyId}/reservations/${id}`;

/**
 * Saves a change to a server property's booking in the reservations table; the store's copy follows.
 * The server refuses what it cannot do (a room taken meanwhile, a step the status does not allow), and that
 * error reaches the screen before the store changes.
 */
export async function saveOnServer(id: string, changes: Record<string, unknown>): Promise<void> {
  const propertyId = requireActivePropertyId();
  if (!isServerProperty(propertyId) || Object.keys(changes).length === 0) return;
  await request<ServerReservation>(reservationPath(propertyId, id), changes, 'PATCH');
}

/** Brings the property's bookings from the reservations table into this session's store, once per call. */
export async function syncReservations(propertyId: string, filters: ReservationDateFilters): Promise<void> {
  if (!isServerProperty(propertyId)) return;
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const rows = await request<ServerReservation[]>(`/properties/${propertyId}/reservations?${query}`);
  store.hydrateReservations(rows.map(fromServerReservation));
}

/**
 * The booking form's fields, named as the reservations and reservation_rooms tables name them. The form
 * sends the same body to both the table and the in-memory store, so this only renames and converts.
 */
function toServerReservation(body: Record<string, unknown>, idempotencyKey?: string) {
  const lines = (Array.isArray(body.roomLines) ? body.roomLines : []) as Array<Record<string, unknown>>;
  const charges = (Array.isArray(body.pendingCharges) ? body.pendingCharges : []) as Array<Record<string, unknown>>;
  const preferences = (body.billingPreferences ?? {}) as Record<string, unknown>;
  return {
    guestId: body.primaryGuestId,
    reservationType: body.bookingCategory,
    bookingSource: body.source,
    bookingMode: body.sourceType,
    bookingType: body.bookingType,
    referenceId: body.externalReferenceId,
    sourceContactNumber: body.sourceContactNumber,
    checkIn: body.checkInDate,
    checkOut: body.checkOutDate,
    checkInTime: body.checkInTime,
    checkOutTime: body.checkOutTime,
    samePlan: body.samePlan,
    ratePlan: body.ratePlan,
    mealPlan: body.mealPlan,
    rooms: lines.map((line) => ({
      roomCategoryId: line.roomTypeId || null,
      roomNumber: line.roomNumber || null,
      adults: line.adults,
      children: line.children,
      infants: line.infants,
      nightlyRate: Number(line.nightlyRate),
      ratePlan: line.ratePlanName,
      mealPlan: line.mealPlanName,
      billingRoute: line.billingRoute,
      occupants: line.occupants,
    })),
    discountAmount: Number(body.discountAmount ?? 0),
    billing: preferences,
    specialRequests: body.specialRequests,
    paymentNotes: body.paymentNotes,
    internalNotes: body.internalNotes,
    extras: charges.map((charge) => ({
      outletId: charge.outletId,
      outletName: charge.outletName,
      description: charge.description,
      quantity: Number(charge.quantity),
      unitAmount: Number(charge.unitAmount),
      billingRoute: charge.billingRoute,
      roomIndex: Math.max(1, lines.findIndex((line) => line.id === charge.roomLineId) + 1),
    })),
    advancePayments: body.pendingPayments,
    tasks: body.tasks,
    idempotencyKey,
  };
}

/** Bookings already made for an idempotency key, so a retry does not book twice. */
const booked = new Map<string, string>();

const within = (date: string, from?: string, to?: string) => (!from || date >= from) && (!to || date <= to);

function requireReservation(id: string): ReservationRow {
  const reservation = store.getReservation(id);
  if (!reservation) throw new Error('This reservation no longer exists.');
  return reservation;
}

/** Records the change and returns the reservation as it now stands. */
function saved(id: string, verb: string, summary: string): ReservationRow {
  store.touchReservation(id);
  recordActivity('reservations', verb, summary, { propertyId: requireActivePropertyId(), resourceId: id });
  return requireReservation(id);
}

/**
 * A reservation that may be changed: refused when it has moved on since the screen read it (`version`),
 * or when its status is not one the action accepts.
 */
export function editableReservation(id: string, version: number | undefined, from?: string[]): ReservationRow {
  const reservation = requireReservation(id);
  if (version !== undefined && reservation.version !== version) {
    throw new Error('This reservation was changed in the meantime. Reload it and try again.');
  }
  if (from && !from.includes(reservation.status)) {
    throw new Error(`This is not possible for a ${reservation.status.toLowerCase().replace('_', '-')} reservation.`);
  }
  return reservation;
}

/** Reservations of the active property. */
/** Whether a cancellation costs the guest anything, and how much. */
export type CancellationCharge = { free: true } | { free: false; amount: number };

export const reservationApi = {
  list: async (search = '', status?: string, page = 1, pageSize = 100, filters: ReservationDateFilters = {}): Promise<PageResult<ReservationRow> & { total: number }> => {
    await syncReservations(requireActivePropertyId(), filters);
    const needle = search.trim().toLowerCase();
    const rows = store.reservations().filter(
      (r) =>
        (!status || r.status === status) &&
        (!needle || [r.bookingCode, r.guestName, r.roomNumber].some((v) => v?.toLowerCase().includes(needle))) &&
        within(r.checkInDate, filters.checkInFrom, filters.checkInTo) &&
        within(r.checkOutDate, filters.checkOutFrom, filters.checkOutTo),
    );
    return { data: rows.slice((page - 1) * pageSize, page * pageSize), page, pageSize, hasMore: page * pageSize < rows.length, total: rows.length };
  },
  get: async (id: string) => requireReservation(id),
  options: async (): Promise<ReservationOptions> => {
    const settings = structuredClone(settingsFor(requireActivePropertyId()));
    const { reservationSettings: rules, terms } = settings;
    return {
      numbering: { reservationPrefix: rules.reservationPrefix },
      bookingRules: {
        allowZeroRateBookings: rules.allowZeroRateBookings,
        daysBetweenCheckInCheckOut: rules.daysBetweenCheckInCheckOut,
        moveCheckInCheckOutBooking: rules.moveCheckInCheckOutBooking,
      },
      mealPlans: settings.mealPlans,
      cancellationRules: settings.cancellationRules,
      terms: { inclusions: terms.inclusions, bookingTerms: terms.bookingTerms, checkInTerms: terms.checkInTerms },
    };
  },
  /** Books the reservation. Give the same `idempotencyKey` on a retry and it is booked only once. */
  create: async (body: Record<string, unknown>, idempotencyKey?: string) => {
    requireActivePropertyId();
    const earlier = idempotencyKey ? booked.get(idempotencyKey) : undefined;
    if (earlier) return requireReservation(earlier);
    // A server property's booking goes into the reservations table first; the store keeps a copy under the same id
    // and booking code, so the other screens show it. A room taken in the meantime is refused here.
    const propertyId = requireActivePropertyId();
    const server = isServerProperty(propertyId)
      ? await request<ServerReservation>(`/properties/${propertyId}/reservations`, toServerReservation(body, idempotencyKey))
      : null;
    const { id } = store.createReservation(server ? { ...body, id: server.id, bookingCode: server.bookingCode } : body);
    if (server) store.refreshReservation(fromServerReservation(server));
    if (idempotencyKey) booked.set(idempotencyKey, id);
    return saved(id, 'create', 'Created a reservation');
  },
  /**
   * New dates re-check the rooms; the other details are edited in place.
   * Give the reservation's `version` so a change made in the meantime is refused, not overwritten.
   */
  update: async (id: string, patch: Record<string, unknown>) => {
    editableReservation(id, typeof patch.version === 'number' ? patch.version : undefined);
    const propertyId = requireActivePropertyId();
    // A server property's booking is saved in the reservations table first, so a room taken in the meantime is
    // refused here; the store then takes the server's copy, with the tax and total the server worked out.
    if (isServerProperty(propertyId)) {
      const changes = toServerUpdate(id, patch);
      if (Object.keys(changes).length > 0) {
        const row = await request<ServerReservation>(reservationPath(propertyId, id), changes, 'PATCH');
        store.refreshReservation(fromServerReservation(row));
      }
      return saved(id, 'update', 'Updated a reservation');
    }
    if (typeof patch.checkInDate === 'string' && typeof patch.checkOutDate === 'string') {
      store.changeStay(id, patch.checkInDate, patch.checkOutDate);
    }
    const details = Object.fromEntries(DETAIL_FIELDS.filter((key) => patch[key] !== undefined).map((key) => [key, patch[key]]));
    store.updateReservationDetails(id, details);
    const amended = Object.fromEntries(AMEND_FIELDS.filter((key) => patch[key] !== undefined).map((key) => [key, patch[key]]));
    if (Object.keys(amended).length > 0) store.amendReservation(id, amended as Partial<ReservationRow>);
    if (patch.status === 'CONFIRMED') store.setReservationStatus(id, 'CONFIRMED');
    return saved(id, 'update', 'Updated a reservation');
  },
  /** Moves one room line to another physical room, named by its room number. */
  assignRoom: async (id: string, roomNumber: string, roomLineId: string, version?: number) => {
    editableReservation(id, version, ['DRAFT', 'CONFIRMED', 'CHECKED_IN']);
    const propertyId = requireActivePropertyId();
    if (isServerProperty(propertyId)) {
      // The room lines were copied from the table as `rl-<booking id>-<line id>`.
      const lineId = roomLineId.startsWith(`rl-${id}-`) ? roomLineId.slice(`rl-${id}-`.length) : roomLineId;
      await request<ServerReservation>(`${reservationPath(propertyId, id)}/rooms/${lineId}`, { roomNumber }, 'PUT');
    }
    store.moveRoom(id, roomNumber, roomLineId);
    return saved(id, 'update', `Moved a reservation to room ${roomNumber}`);
  },
  /** The charge is kept with the reason, as the booking's note and in the activity log. */
  cancel: async (id: string, reason: string, version?: number, charge?: CancellationCharge) => {
    editableReservation(id, version, ['DRAFT', 'CONFIRMED']);
    const note = charge ? `${reason} · ${charge.free ? 'Cancelled free of charge' : `Cancelled with a charge of ${charge.amount.toFixed(2)}`}` : reason;
    await saveOnServer(id, { status: 'CANCELLED', internalNotes: note });
    store.cancelReservation(id, note);
    return saved(id, 'cancel', 'Cancelled a reservation');
  },
  confirm: async (id: string, version?: number) => {
    editableReservation(id, version, ['DRAFT']);
    await saveOnServer(id, { status: 'CONFIRMED' });
    store.setReservationStatus(id, 'CONFIRMED');
    return saved(id, 'update', 'Confirmed a reservation');
  },
  noShow: async (id: string, version?: number) => {
    editableReservation(id, version, ['CONFIRMED']);
    await saveOnServer(id, { status: 'NO_SHOW' });
    store.setReservationStatus(id, 'NO_SHOW');
    return saved(id, 'update', 'Marked a reservation as a no-show');
  },
  addPayment: async (id: string, payment: { amount: string; method: string; reference?: string }, version?: number) => {
    editableReservation(id, version);
    if (!(Number(payment.amount) > 0)) throw new Error('Enter an amount above zero.');
    const propertyId = requireActivePropertyId();
    // A server property keeps the payment on the booking, so it is still there after a reload; the server also
    // refuses a payment above the balance due.
    if (isServerProperty(propertyId)) {
      await request<ServerReservation>(`${reservationPath(propertyId, id)}/payments`, {
        amount: Number(payment.amount),
        method: payment.method,
        ...(payment.reference ? { reference: payment.reference } : {}),
      });
    }
    store.addReservationPayment(id, payment);
    return saved(id, 'update', 'Recorded a reservation payment');
  },
};
