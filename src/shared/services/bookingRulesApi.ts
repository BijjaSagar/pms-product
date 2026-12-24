import { request } from './http';
import { isServerProperty } from './serverProperty';
import type { CheckInPayment } from './stayApi';

/** What a property asks of its bookings. Percentages of a charge are of the first night. */
export interface BookingRules {
  freeCancelDays: number;
  freeCancelTime: string;
  lateCancelPercent: number;
  noShowPercent: number;
  noShowFrom: string;
  priceFloorPercent: number;
  /** How long a hold lasts, and the time on the evening before arrival it never goes past. */
  holdHours: number;
  holdLatestTime: string;
  /** When a booking without a guarantee is let go on the arrival day. */
  releaseTime: string;
  quoteDays: number;
  advanceRule: AdvanceRule;
  advancePercent: number;
  /** What must be paid before the key is given, and what a guest may charge to the room (null: no limit). */
  checkInPayment: CheckInPayment;
  roomChargeLimit: number | null;
  /** Days after check-out until ID photos are removed (null: they are kept). */
  idPhotoDays: number | null;
  wifiCode: string | null;
}
export type AdvanceRule = 'NONE' | 'FIRST_NIGHT' | 'PERCENT' | 'FULL';
export const ADVANCE_RULES: Array<{ value: AdvanceRule; label: string }> = [
  { value: 'FIRST_NIGHT', label: 'The first night' },
  { value: 'PERCENT', label: 'A share of the total' },
  { value: 'FULL', label: 'The whole stay' },
  { value: 'NONE', label: 'No advance' },
];

export const CHECK_IN_PAYMENTS: Array<{ value: CheckInPayment; label: string }> = [
  { value: 'WHOLE_STAY', label: 'The whole stay' },
  { value: 'FIRST_NIGHT', label: 'The first night' },
  { value: 'NONE', label: 'Nothing' },
];

const path = (propertyId: string) => `/properties/${propertyId}/booking-rules`;

/** Kept only on the server; a demonstration property has none. */
export const bookingRulesApi = {
  get: async (propertyId: string): Promise<BookingRules | null> => (isServerProperty(propertyId) ? request<BookingRules>(path(propertyId)) : null),
  save: (propertyId: string, rules: BookingRules) => request<BookingRules>(path(propertyId), rules, 'PUT'),
};
