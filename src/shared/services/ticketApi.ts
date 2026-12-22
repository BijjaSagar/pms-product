import { request } from './http';

export type TicketSeverity = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type TicketStatus = 'OPEN' | 'ASSIGNED' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';

/** A request to the platform's support desk. Only the property and owner names travel with it, never hotel records. */
export interface Ticket {
  id: string;
  /** The short number people quote, shown as a hash and the number. */
  number: number;
  subject: string;
  description: string;
  severity: TicketSeverity;
  status: TicketStatus;
  ownerId: string;
  ownerName: string;
  propertyId: string | null;
  propertyName: string | null;
  raisedBy: { id: string; name: string; role: string };
  assignee: { id: string; name: string | null } | null;
  resolutionNote: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  firstResponseAt: string | null;
  escalatedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
}

export interface TicketComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  /** The support desk's own note; the raiser never receives it. */
  internal: boolean;
  createdAt: string;
}

export type TicketDetail = Ticket & { comments: TicketComment[] };

export interface NewTicketInput {
  subject: string;
  description: string;
  severity: TicketSeverity;
  /** Owners only; staff always raise for their own property. */
  propertyId?: string;
}

/** The people who raise tickets (owners and staff) and the people who work them (managers and the support desk). */
export const ticketApi = {
  list: () => request<Ticket[]>('/tickets'),
  get: (id: string) => request<TicketDetail>(`/tickets/${id}`),
  create: (body: NewTicketInput) => request<Ticket>('/tickets', body),
  assign: (id: string, version: number) => request<Ticket>(`/tickets/${id}/assign`, { version }),
  escalate: (id: string, version: number) => request<Ticket>(`/tickets/${id}/escalate`, { version }),
  resolve: (id: string, note: string, version: number) => request<Ticket>(`/tickets/${id}/resolve`, { note, version }),
  close: (id: string, version: number) => request<Ticket>(`/tickets/${id}/close`, { version }),
  comment: (id: string, body: string, internal: boolean) => request<TicketComment>(`/tickets/${id}/comments`, { body, internal }),
};
