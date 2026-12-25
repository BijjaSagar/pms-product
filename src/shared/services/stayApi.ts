import { request, requestBlob, uploadFile } from './http';
import { requireActivePropertyId } from './propertyAccess';

/** The papers of a stay: IDs, the registration card, invoices and Form III. Only hotels kept on the server have them. */

export const ID_TYPES = ['Aadhaar', 'Passport', 'Driving licence', 'Voter ID', 'OCI card'];
export type PhotoSide = 'FRONT' | 'BACK';
export interface GuestRecord {
  guestNo: number; fullName: string; dob: string | null; gender: string | null; nationality: string | null; phone: string | null; address: string | null;
  idType: string | null; idLast4: string | null; idExpires: string | null; visaLast4: string | null; visaExpires: string | null;
  arrivedIndiaOn: string | null; comingFrom: string | null; goingTo: string | null; visitReason: string | null;
  photos: PhotoSide[]; form3: boolean;
  /** What is still to be filled in, in words. */
  missing: string[];
}
/** The numbers are sent only when they were typed anew; the server never gives them back here. */
export type GuestChanges = Omit<GuestRecord, 'guestNo' | 'photos' | 'form3' | 'missing' | 'idLast4' | 'visaLast4'> & { idNumber?: string; visaNumber?: string };

export type CheckInPayment = 'NONE' | 'FIRST_NIGHT' | 'WHOLE_STAY';
export interface CheckInState {
  status: string; adults: number; idsNeeded: boolean;
  guests: Array<GuestRecord & { saved: boolean }>;
  waiting: string[];
  card: { kind: 'SCREEN' | 'PAPER'; signature: string | null; signedAt: string } | null;
  cardNeeded: boolean;
  payment: { rule: CheckInPayment; total: string; paid: string; balance: string; due: string };
  rooms: Array<{ lineId: string; number: string | null; type: string | null; status: string; ready: boolean }>;
  wifiCode: string | null; roomChargeLimit: number | null; allowRoomCharges: boolean;
  dateProblem: string | null; insideProblem: string | null;
}

export interface StayBill { nights: number; room: string; tax: string; other: string; total: string; toPay: string }
export interface StayOptions {
  now: StayBill; after: StayBill;
  lines: Array<{ lineId: string; number: string | null; problem: string | null }>;
  rooms: Array<{ number: string; typeId: string; status: string; ready: boolean }>;
}

export interface Invoice {
  id: string; folioId: string; reservationId: string; number: string; issuedAt: string; issuedBy: string;
  billTo: { name: string; gst: string | null; address: string | null };
  seller: { name: string; gst: string | null; address: string };
  lines: Array<{ lineId: string; date: string; description: string; sac: string; amount: string; taxRate: number; tax: string; total: string }>;
  taxable: string; tax: string; total: string;
  cancelled: { at: string; by: string | null; reason: string | null } | null;
}

export interface FormThreeGuest extends GuestRecord {
  id: string; reservationId: string; bookingCode: string; rooms: string[]; arrivedAt: string; dueBy: string;
  sent: { at: string; by: string | null; reference: string | null } | null;
}

const property = () => `/properties/${requireActivePropertyId()}`;
const stay = (id: string) => `${property()}/reservations/${id}`;
const photo = (id: string, guestNo: number, side: PhotoSide) => `${stay(id)}/guests/${guestNo}/photos/${side.toLowerCase()}`;

export const stayApi = {
  checkIn: (id: string) => request<CheckInState>(`${stay(id)}/check-in`),
  saveGuest: (id: string, guestNo: number, guest: GuestChanges) => request<CheckInState>(`${stay(id)}/guests/${guestNo}`, guest, 'PUT'),
  savePhoto: (id: string, guestNo: number, side: PhotoSide, file: Blob) => uploadFile<CheckInState>(photo(id, guestNo, side), file),
  /** Every opening is written in the activity log. */
  openPhoto: (id: string, guestNo: number, side: PhotoSide) => requestBlob(photo(id, guestNo, side)),
  sign: (id: string, card: { kind: 'SCREEN'; signature: string } | { kind: 'PAPER' }) => request<CheckInState>(`${stay(id)}/registration-card`, card, 'PUT'),
  options: (id: string, checkOut: string) => request<StayOptions>(`${stay(id)}/stay-options?checkOut=${checkOut}`),
  invoices: (id: string) => request<Invoice[]>(`${stay(id)}/invoices`),
  /** Puts what is on a folio and on no invoice yet on a new one. */
  makeInvoice: (folioId: string) => request<Invoice>(`${property()}/folios/${folioId}/invoices`, {}),
  formThree: () => request<FormThreeGuest[]>(`${property()}/desk/form-iii`),
  formThreeNumbers: (guestId: string) => request<{ idNumber: string | null; visaNumber: string | null }>(`${property()}/desk/form-iii/${guestId}/numbers`),
  formThreeSent: (guestId: string, reference: string) => request<FormThreeGuest[]>(`${property()}/desk/form-iii/${guestId}/sent`, { reference }),
};
