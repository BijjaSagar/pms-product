import { request } from './http';

/**
 * A property's WhatsApp connection and message templates. Super Super Admin only. The access token is write-only:
 * the server seals it and answers only "set" or "not set".
 */
export interface WhatsappConnection {
  providers: Array<{ id: string; label: string }>;
  provider: string;
  businessAccountId: string | null;
  phoneNumberId: string | null;
  token: 'set' | 'not set';
  enabled: boolean;
  version: number | null;
  updatedAt: string | null;
}

export interface WhatsappConnectionInput {
  provider?: string;
  businessAccountId?: string | null;
  phoneNumberId?: string | null;
  /** A new token; `null` removes the stored one; leave out to keep it. */
  token?: string | null;
  enabled?: boolean;
}

export type TemplateStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export const TEMPLATE_STATUSES: TemplateStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];

export interface WhatsappTemplate {
  id: string;
  propertyId: string | null;
  /** The platform's default for every property, or this property's own. */
  scope: 'platform' | 'property';
  event: string;
  language: string;
  name: string;
  body: string;
  providerTemplateId: string | null;
  status: TemplateStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsappTemplateInput {
  event: string;
  language: string;
  name: string;
  body: string;
  providerTemplateId?: string | null;
  status?: TemplateStatus;
}

const connectionPath = (propertyId: string) => `/platform/properties/${propertyId}/settings/whatsapp`;

export const whatsappApi = {
  save: (propertyId: string, body: WhatsappConnectionInput) => request<WhatsappConnection>(connectionPath(propertyId), body, 'PATCH'),
  /** Sends one message to a number, using the saved connection. */
  test: (propertyId: string, to: string) => request<{ sent: boolean; messageId: string; to: string }>(`${connectionPath(propertyId)}/test`, { to }),
  /** The platform defaults and this property's own templates. */
  templates: (propertyId: string) => request<WhatsappTemplate[]>(`/platform/whatsapp-templates?propertyId=${propertyId}`),
  /** Without a `propertyId` the template is a platform default for every property. */
  createTemplate: (body: WhatsappTemplateInput & { propertyId?: string | null }) => request<WhatsappTemplate>('/platform/whatsapp-templates', body),
  updateTemplate: (id: string, body: Partial<WhatsappTemplateInput>) => request<WhatsappTemplate>(`/platform/whatsapp-templates/${id}`, body, 'PATCH'),
};
