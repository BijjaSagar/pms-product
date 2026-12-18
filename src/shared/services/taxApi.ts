import { TAX_RATE } from '../mocks/catalog';
import type { TaxRules } from '../utils/tax';
import { request } from './http';
import { isServerProperty } from './serverProperty';

export const taxApi = {
  /** The rules bookings are priced with: the server's for a server property, the demo's flat rate otherwise. */
  rules: async (propertyId: string): Promise<TaxRules> =>
    isServerProperty(propertyId)
      ? request<TaxRules>(`/properties/${propertyId}/tax-settings`)
      : { roomSlabs: [{ upTo: null, ratePercent: TAX_RATE * 100 }], extrasRatePercent: TAX_RATE * 100 },
};
