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
}

const path = (propertyId: string) => `/properties/${propertyId}/booking-rules`;

/** Kept only on the server; a demonstration property has none. */
export const bookingRulesApi = {
  get: async (propertyId: string): Promise<BookingRules | null> => (isServerProperty(propertyId) ? request<BookingRules>(path(propertyId)) : null),
  save: (propertyId: string, rules: BookingRules) => request<BookingRules>(path(propertyId), rules, 'PUT'),
};
