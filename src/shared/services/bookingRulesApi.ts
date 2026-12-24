import { request } from './http';
import { isServerProperty } from './serverProperty';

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
}
export type AdvanceRule = 'NONE' | 'FIRST_NIGHT' | 'PERCENT' | 'FULL';
export const ADVANCE_RULES: Array<{ value: AdvanceRule; label: string }> = [
  { value: 'FIRST_NIGHT', label: 'The first night' },
  { value: 'PERCENT', label: 'A share of the total' },
  { value: 'FULL', label: 'The whole stay' },
  { value: 'NONE', label: 'No advance' },
];

const path = (propertyId: string) => `/properties/${propertyId}/booking-rules`;

/** Kept only on the server; a demonstration property has none. */
export const bookingRulesApi = {
  get: async (propertyId: string): Promise<BookingRules | null> => (isServerProperty(propertyId) ? request<BookingRules>(path(propertyId)) : null),
  save: (propertyId: string, rules: BookingRules) => request<BookingRules>(path(propertyId), rules, 'PUT'),
};
