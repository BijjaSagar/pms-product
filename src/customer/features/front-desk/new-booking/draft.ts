import type { DeskGuest, Guarantee, Offer, Offers, OfferType } from '../../../../shared/services/deskApi';
import type { NavDraft } from '../../../../shared/config/navigation';
import { shiftDate } from '../../../../shared/utils/date';
import { hotelToday } from '../deskText';
import { newPayment, type PaymentDraft } from '../deskPayment';

/** What the four steps gather before anything is saved. */
export interface BookingDraft {
  checkIn: string; checkOut: string; adults: string; children: string; rooms: string;
  source: string; mode: string; partner: string;
  /** `type id|offer key` of the price that was picked. */
  picked: string;
  /** A price typed by hand, with the reason a price under the hotel's limit needs. */
  price: { nightly: string; reason: string } | null;
  /** The room picked on the calendar, by its number and the name of its type. */
  room: { number: string; type: string } | null;
  guest: DeskGuest | null; isNew: boolean;
  name: string; phone: string; email: string; nationality: string;
  arrivalTime: string; reason: string; requests: string; note: string;
  /** Someone else books, or a company pays. */
  forOther: boolean; booker: string; company: string; gst: string; roomBillTo: string; extrasBillTo: string;
  guarantee: Guarantee | null; payment: PaymentDraft | null; shortReason: string; reference: string;
  told: boolean;
}

export const emptyDraft = (from?: NavDraft): BookingDraft => {
  const checkIn = from?.checkIn ?? hotelToday();
  return {
    checkIn, checkOut: from?.checkOut ?? shiftDate(checkIn, 1), adults: '2', children: '0', rooms: '1',
    source: 'Direct', mode: 'Phone', partner: '', picked: '', price: null,
    room: from?.roomNumber ? { number: from.roomNumber, type: from.roomType ?? '' } : null,
    guest: null, isNew: false, name: '', phone: '', email: '', nationality: 'Indian',
    arrivalTime: '14:00', reason: '', requests: '', note: '',
    forOther: false, booker: '', company: '', gst: '', roomBillTo: 'To Guest', extrasBillTo: 'To Guest',
    guarantee: null, payment: null, shortReason: '', reference: '', told: false,
  };
};

const whole = (value: string, least: number) => /^\d+$/.test(value) && Number(value) >= least && Number(value) <= 20;
/** What is wrong with the dates and numbers of guests, or null when rooms can be looked up. */
export function stayProblem(draft: BookingDraft): string | null {
  if (!draft.checkIn || !draft.checkOut) return 'Choose both dates.';
  if (draft.checkOut <= draft.checkIn) return 'The departure has to be after the arrival.';
  if (!whole(draft.adults, 1)) return 'Enter 1 to 20 adults.';
  if (!whole(draft.children, 0)) return 'Enter 0 to 20 children.';
  if (!whole(draft.rooms, 1)) return 'Enter 1 to 20 rooms.';
  if (Number(draft.rooms) > Number(draft.adults)) return 'Each room needs at least one adult.';
  return null;
}

export interface Pricing {
  type: OfferType; offer: Offer; rooms: number; nights: number;
  nightly: number; roomTotal: number; tax: number; taxPercent: number; total: number;
  /** The advance the rule asks for, for the price that is charged. */
  advance: number;
  /** The typed price is under what the desk may give by itself. */
  belowFloor: boolean;
}

const cents = (value: number) => Math.round(value * 100) / 100;

/** The price of the stay as the server will work it out; the booking takes the server's own figures. */
export function pricingOf(draft: BookingDraft, offers: Offers | null): Pricing | null {
  const [typeId, key] = draft.picked.split('|');
  const type = offers?.types.find((item) => item.id === typeId);
  const offer = type?.offers.find((item) => item.key === key);
  if (!offers || !type || !offer) return null;
  const rooms = Number(draft.rooms);
  const typed = draft.price && Number(draft.price.nightly) > 0 ? Number(draft.price.nightly) : null;
  const base = { type, offer, rooms, nights: offers.nights };
  if (typed === null) {
    return { ...base, nightly: Number(offer.nightly), roomTotal: Number(offer.roomTotal), tax: Number(offer.tax), taxPercent: offer.taxPercent, total: Number(offer.total), advance: Number(offer.advance), belowFloor: false };
  }
  const taxPercent = (offers.roomSlabs.find((slab) => slab.upTo === null || typed <= slab.upTo) ?? { ratePercent: 0 }).ratePercent;
  const roomTotal = cents(typed * rooms * offers.nights);
  const tax = cents((roomTotal * taxPercent) / 100);
  const total = cents(roomTotal + tax);
  return {
    ...base, nightly: typed, roomTotal, tax, taxPercent, total,
    advance: Number(offer.total) > 0 ? cents((Number(offer.advance) / Number(offer.total)) * total) : 0,
    belowFloor: typed < Number(offer.nightly) * (1 - offers.priceFloorPercent / 100),
  };
}

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** What the guest step still misses, or null. */
export function guestProblem(draft: BookingDraft): string | null {
  if (!draft.guest && !draft.isNew) return 'Find the guest, or add a new one.';
  if (draft.guest?.blockedReason) return `${draft.guest.name} is on the do-not-accept list.`;
  if (draft.name.trim().length < 2) return 'Enter the full name.';
  if (draft.phone.replace(/\D/g, '').length < 6) return 'Enter a mobile number.';
  if (draft.email.trim() && !EMAIL.test(draft.email.trim())) return 'Enter a valid email address.';
  if (draft.nationality.trim() === '') return 'Enter the nationality.';
  return null;
}

export const paymentOf = (draft: BookingDraft, pricing: Pricing): PaymentDraft => draft.payment ?? newPayment(pricing.advance);

/** What the payment step still misses, or null. */
export function paymentProblem(draft: BookingDraft, pricing: Pricing, mayGoShort: boolean): string | null {
  if (!draft.guarantee) return 'Choose how the booking is guaranteed.';
  if (draft.guarantee === 'COMPANY') return draft.company.trim() ? null : 'Enter the company that pays.';
  if (draft.guarantee === 'CHANNEL') return draft.reference.trim() ? null : 'Enter the booking number at the channel.';
  if (draft.guarantee === 'NONE') return null;
  const payment = paymentOf(draft, pricing);
  const amount = Number(payment.amount);
  if (!(amount > 0)) return 'Enter the advance.';
  if (amount > pricing.total + 0.005) return 'The advance is more than the whole stay costs.';
  if (payment.method !== 'Cash' && !payment.reference.trim()) return 'Enter the payment reference.';
  if (amount < pricing.advance - 0.005) {
    if (!mayGoShort) return 'The advance is less than the rule asks for. Only a manager can allow this.';
    if (draft.shortReason.trim().length < 3) return 'Say why a smaller advance is allowed.';
  }
  return null;
}
