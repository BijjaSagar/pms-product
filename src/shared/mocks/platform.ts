import type { ActivityEntry } from '../services/activityApi';
import type { UserRoleKey } from '../services/authApi';
import type { PropertyDetails } from '../services/propertyApi';

/**
 * What the in-memory screens still need of the platform. Accounts and properties come from the server and
 * are copied in as they are loaded (see `serverAccount.ts`); nothing here is a demo person or hotel.
 */

export interface Account {
  id: string;
  email: string;
  name: string;
  password: string;
  role: UserRoleKey;
  isActive: boolean;
  mustChangePassword: boolean;
  /** The properties this person can open. */
  propertyIds: string[];
  /** The properties this person may change the setup of. */
  adminPropertyIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export const blankProperty = (fields: Pick<PropertyDetails, 'id' | 'name' | 'code' | 'city'> & Partial<PropertyDetails>): PropertyDetails => ({
  propertyGroup: null, googleAnalyticsTag: null, metaPixel: null,
  addressLine1: null, addressLine2: null, postalCode: null, country: 'India', state: null,
  primaryPhone: null, secondaryPhone: null, website: null, defaultCurrency: 'INR', ignoreDecimalInBillSettlement: false,
  checkoutToleranceValue: null, locationMapUrl: null, latitude: null, longitude: null,
  propertySegment: null, propertyType: null, taxType: null, gstn: null, tripAdvisorListingName: null,
  tripAdvisorPropertyId: null, googleListingName: null, trivagoListingName: null,
  corporateAddress: null, autoConfirmBookings: false, numberOfFloors: null, totalRooms: null, isActive: true,
  ...fields,
});

export const properties: PropertyDetails[] = [];

/** When each property was added; the property record itself carries no date. */
export const propertyCreatedAt = new Map<string, string>();

export const accounts: Account[] = [];

/** The changes made in this session, newest first; the activity log reads it. */
export const activityLog: ActivityEntry[] = [];
