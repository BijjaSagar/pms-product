import { store } from '../mocks/store';
import { todayIso } from '../utils/date';
import { requireActivePropertyId } from './propertyAccess';
import { editableReservation, keepServerCopy, saveOnServer, syncReservations, type CheckOutChoice, type ReservationRow } from './reservationApi';

export interface StayRow extends ReservationRow {
  guestId?: string | null;
  guestName: string | null; roomNumber: string | null; roomStatus?: string | null; roomReady?: boolean;
  folioId?: string | null; folioNo?: string | null; balance?: string;
}
export interface StayList { businessDate: string; data: StayRow[] }

/** The stays touching today, brought in from the database first, so the lists below see every booking and not only this session's. */
const syncToday = () => syncReservations(requireActivePropertyId(), { checkInTo: todayIso(), checkOutFrom: todayIso() });

/** What the desk notes when it gives the key; the reason is a manager's, for what is not as the rules ask. */
export interface CheckInDetails {
  keysGiven?: number; vehicleNumber?: string | null; allowRoomCharges?: boolean; roomChargeLimit?: number | null; acceptRoomNotReady?: boolean; overrideReason?: string;
}

export const frontDeskApi = {
  arrivals: async () => {
    await syncToday();
    return store.arrivals();
  },
  departures: async () => {
    await syncToday();
    return store.departures();
  },
  inHouse: async () => {
    await syncToday();
    return store.inHouse();
  },
  // A server property's stay is saved on the server first, so a check-in survives a reload and a refusal reaches the screen.
  checkIn: async (id: string, version?: number, details: CheckInDetails = {}): Promise<ReservationRow> => {
    editableReservation(id, version, ['CONFIRMED']);
    const row = await saveOnServer(id, { status: 'CHECKED_IN', ...details });
    store.checkIn(id);
    keepServerCopy(row);
    store.touchReservation(id);
    return editableReservation(id, undefined);
  },
  checkOut: async (id: string, version?: number, choice: CheckOutChoice = {}): Promise<ReservationRow> => {
    editableReservation(id, version, ['CHECKED_IN']);
    const row = await saveOnServer(id, { status: 'CHECKED_OUT', ...choice });
    store.checkOut(id);
    keepServerCopy(row);
    store.touchReservation(id);
    return editableReservation(id, undefined);
  },
  extend: async (id: string, newCheckOutDate: string, version?: number) => {
    editableReservation(id, version, ['DRAFT', 'CONFIRMED', 'CHECKED_IN']);
    await saveOnServer(id, { checkOut: newCheckOutDate });
    const updated = store.extend(id, newCheckOutDate);
    store.touchReservation(id);
    return updated;
  },
};
