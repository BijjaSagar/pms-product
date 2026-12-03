import { request } from './http';
import { requireActivePropertyId } from './propertyAccess';

/**
 * An OTA on the platform's master list. Only the Super Super Admin edits the list; each property gets the channels
 * enabled for it (see `platformSettingsApi`), and an owner is offered only those that are also still switched on here.
 */
export interface OtaChannel {
  /** The channel's stable id, made from its name when it was added. */
  code: string;
  name: string;
  region: string | null;
  /** Off hides the channel from every property and stops it being newly enabled for any. */
  isActive: boolean;
  sortOrder: number;
  logoUrl: string | null;
  apiType: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface OtaChannelInput {
  name: string;
  region?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export const otaChannelApi = {
  /** Super Super Admin: every channel on the master list, switched off or not. */
  listAll: () => request<OtaChannel[]>('/ota-channels'),
  create: (body: OtaChannelInput) => request<OtaChannel>('/ota-channels', body),
  update: (code: string, body: Partial<OtaChannelInput>) => request<OtaChannel>(`/ota-channels/${code}`, body, 'PATCH'),
  /** The channels the open property may connect: enabled for it by the platform, and still switched on. */
  available: () => request<OtaChannel[]>(`/properties/${requireActivePropertyId()}/channels/available`),
  /** Every channel switched on in the master list, in its order, each marked `enabled` for the open property. */
  distribution: () => request<DistributionChannel[]>(`/properties/${requireActivePropertyId()}/channels/distribution`),
};

/** A master-list channel as the Room Calendar's Distribution Status shows it. */
export interface DistributionChannel extends OtaChannel {
  /** The platform has enabled this channel for the property, so its rooms are offered there. */
  enabled: boolean;
}
