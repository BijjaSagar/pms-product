import type { PropertyStatus } from '../services/ownerApi';
import type { BadgeTone } from './status';

/** How a property's place in onboarding is worded and coloured, for the platform and the owner alike. */
export const PROPERTY_STATUS: Record<PropertyStatus, { label: string; tone: BadgeTone }> = {
  PENDING_REVIEW: { label: 'Awaiting approval', tone: 'warning' },
  REJECTED: { label: 'Needs changes', tone: 'danger' },
  PENDING_ACTIVATION: { label: 'Awaiting activation key', tone: 'info' },
  ACTIVE: { label: 'Active', tone: 'success' },
};

export const propertyStatusLabel = (status: PropertyStatus): string => PROPERTY_STATUS[status].label;
