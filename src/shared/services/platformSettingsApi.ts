import { request } from './http';
import type { WhatsappConnection } from './whatsappApi';

/**
 * The platform settings of one property (OTA channels and WhatsApp). Super Super Admin only: the server
 * refuses everyone else, and answers 404 for anything else inside a property.
 */
export interface PlatformSettingsSummary {
  propertyId: string;
  propertyName: string;
  /** The number of the latest saved version of any area; 0 when nothing was saved yet. */
  version: number;
  channels: { enabledCodes: string[]; version: number | null; updatedAt: string | null };
  whatsapp: WhatsappConnection;
}

export const platformSettingsApi = {
  summary: (propertyId: string) => request<PlatformSettingsSummary>(`/platform/properties/${propertyId}/settings`),
  /** Replaces the channels enabled for the property. Every save is a new version. */
  saveChannels: (propertyId: string, codes: string[]) =>
    request<{ enabledCodes: string[]; version: number; updatedAt: string }>(`/platform/properties/${propertyId}/settings/channels`, { codes }, 'PATCH'),
};
