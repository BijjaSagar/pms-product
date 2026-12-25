import { store } from '../mocks/store';
import { shiftDate, todayIso } from '../utils/date';
import { housekeepingReportApi, type HousekeepingWorkload } from './housekeepingReportApi';
import { requireActivePropertyId } from './propertyAccess';
import { syncReservations } from './reservationApi';
import { isServerProperty } from './serverProperty';

export interface DailyFlashRow {
  businessDate: string; propertyName: string; arrivals: Array<{ id: string; bookingCode: string; guestName: string | null; checkOutDate: string; party: string }>;
  departures: Array<{ id: string; bookingCode: string; guestName: string | null; checkInDate: string }>;
  inHouseCount: number; rooms: { total: number; ready: number; dirty: number; toInspect: number; occupied: number; outOfService: number };
  housekeeping: { open: number; urgent: number; unassigned: number }; maintenance: { open: number; urgent: number };
}
export interface OccupancyReportRow {
  from: string; to: string; nights: number; rooms: number; availableRoomNights: number; soldRoomNights: number;
  unsoldRoomNights: number; occupancyPct: string; reconciliation: { overlappingReservations: number; reservationRoomLines: number; expectedRoomNights: number; claimedRoomNights: number; matches: boolean };
}
export interface BookedNightRow { date: string; occupancyPct: number; adr: number | null }
export interface RevenueReportRow {
  from: string; to: string; nights: number; currencyCode: string; roomRevenue: string; otherRevenue: string; taxTotal: string;
  grossRevenue: string; paymentsCollected: string; paymentsRefunded: string; paymentsNetCollected: string;
  soldRoomNights: number; availableRoomNights: number; adr: string; revpar: string;
}
export interface MovementReportRow {
  from: string; to: string; currencyCode: string; rows: Array<{ bookingCode: string; guestName: string | null; status: string; checkInDate: string; checkOutDate: string; nights: number; roomNumber: string | null; adults: number; children: number }>;
}
export const reportsApi = {
  dailyFlash: async (date?: string) => {
    const day = date ?? todayIso();
    const propertyId = requireActivePropertyId();
    await syncReservations(propertyId, { checkInTo: day, checkOutFrom: day });
    const flash = store.dailyFlash(day);
    if (!isServerProperty(propertyId)) return flash;
    // Room state, cleaning jobs and repairs live on the server. A person without the operations report keeps the demo numbers.
    const now = await housekeepingReportApi.today(propertyId).catch(() => null);
    if (!now) return flash;
    return {
      ...flash,
      rooms: { total: now.rooms.total, ready: now.rooms.ready, dirty: now.rooms.dirty, toInspect: now.rooms.toInspect, occupied: now.rooms.occupied, outOfService: now.rooms.outOfService },
      housekeeping: { open: now.jobs.open, urgent: now.jobs.urgent, unassigned: now.jobs.unassigned },
      maintenance: { open: now.maintenance.open, urgent: now.maintenance.urgent },
    };
  },
  occupancy: async (from: string, to: string) => {
    await syncReservations(requireActivePropertyId(), { checkInTo: to, checkOutFrom: from });
    return store.occupancyReport(from, to);
  },
  /** The coming nights as they are booked now. */
  bookedNights: async (from: string, days: number) => {
    await syncReservations(requireActivePropertyId(), { checkInTo: shiftDate(from, days - 1), checkOutFrom: from });
    return store.bookedNights(from, days);
  },
  revenue: async (from: string, to: string) => {
    await syncReservations(requireActivePropertyId(), { checkInTo: to, checkOutFrom: from });
    return store.revenueReport(from, to);
  },
  movement: async (from: string, to: string) => {
    await syncReservations(requireActivePropertyId(), { checkInTo: to, checkOutFrom: from });
    return store.movementReport(from, to);
  },
  /** Null when the property keeps no housekeeping on the server, or the person may not read it. */
  housekeeping: async (from: string, to: string): Promise<HousekeepingWorkload | null> => {
    const propertyId = requireActivePropertyId();
    return isServerProperty(propertyId) ? housekeepingReportApi.workload(propertyId, from, to).catch(() => null) : null;
  },
  exportDailyFlash: (date: string) => `/reports/daily-flash/export.csv?${new URLSearchParams({ date })}`,
  exportOccupancy: (from: string, to: string) => `/reports/occupancy/export.csv?${new URLSearchParams({ from, to })}`,
  exportRevenue: (from: string, to: string) => `/reports/revenue/export.csv?${new URLSearchParams({ from, to })}`,
  exportMovement: (from: string, to: string) => `/reports/arrivals-departures/export.csv?${new URLSearchParams({ from, to })}`,
};
