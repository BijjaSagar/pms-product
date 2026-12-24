import { useState, type ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Card } from '../../../shared/components/ui/display';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavDraft, NavTarget } from '../../../shared/config/navigation';
import { deskApi, type Booking, type BookingKind, type Offers } from '../../../shared/services/deskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { StepNotice } from '../reservations/StayStepParts';
import { BookedPage } from './BookedPage';
import { Line, PageHead } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { fromHotelClock, hotelClock, plural, rupees, stayText, when, hotelToday } from './deskText';
import { emptyDraft, guestProblem, paymentOf, paymentProblem, pricingOf, stayProblem, type BookingDraft, type Pricing } from './new-booking/draft';
import { StepCheck } from './new-booking/StepCheck';
import { StepGuest } from './new-booking/StepGuest';
import { StepPayment } from './new-booking/StepPayment';
import { StepRooms } from './new-booking/StepRooms';

const STEPS = ['Dates and rooms', 'Guest', 'Payment', 'Check and confirm'];

/** A new booking in four steps. The calendar opens it with a room and dates filled in. */
export function NewBookingPage({ go, from }: { go: (target: NavTarget) => void; from?: NavDraft }) {
  const [made, setMade] = useState<Booking | null>(null);
  const [round, setRound] = useState(0);
  if (made) {
    return <BookedPage row={made} go={go} onAnother={() => { setMade(null); setRound((value) => value + 1); }} />;
  }
  return <Steps key={round} go={go} from={round === 0 ? from : undefined} onMade={setMade} />;
}

function Steps({ go, from, onMade }: { go: (target: NavTarget) => void; from?: NavDraft; onMade: (row: Booking) => void }) {
  const { can } = useAuth();
  const [draft, setDraft] = useState<BookingDraft>(() => emptyDraft(from));
  const [step, setStep] = useState(0);
  const [asked, setAsked] = useState(false);
  const [holding, setHolding] = useState(false);
  const [bookingKey] = useState(() => newIdempotencyKey('booking'));
  const { busy, error, setError, run, dialog } = useDeskChange();
  const set = (changes: Partial<BookingDraft>) => {
    setError('');
    setDraft((current) => ({ ...current, ...changes }));
  };

  const query = { checkIn: draft.checkIn, checkOut: draft.checkOut, adults: Number(draft.adults), children: Number(draft.children), rooms: Number(draft.rooms), source: draft.source };
  const canLook = stayProblem(draft) === null;
  const offers = useApiResource<Offers | null>(() => (canLook ? deskApi.offers(query) : Promise.resolve(null)), [canLook, JSON.stringify(query)]);
  const pricing = pricingOf(draft, offers.data);

  const priceProblem = !pricing ? 'Choose a room and price.'
    : draft.price && !(Number(draft.price.nightly) > 0) ? 'Enter a price above zero.'
      : pricing.belowFloor && !can('reservation.price-override') ? 'This price is too low. Only a manager can allow this.'
        : pricing.belowFloor && draft.price!.reason.trim().length < 3 ? 'Say why this low price is given.' : null;
  const roomProblem = stayProblem(draft) ?? priceProblem;
  const full = !!pricing?.type.full;
  const problems = [
    roomProblem ?? (full ? 'This room type is full. Put the guest on the waitlist, or choose another type.' : null),
    guestProblem(draft),
    pricing ? paymentProblem(draft, pricing, can('stay.override')) : 'Choose a room and price.',
    draft.told ? null : 'Tell the guest the price and the rule, then tick the box.',
  ];
  const firstOpen = problems.findIndex((problem) => problem !== null);
  const reach = firstOpen < 0 ? STEPS.length - 1 : firstOpen;

  const show = (next: number) => {
    setAsked(false);
    setStep(next);
    document.querySelector('[data-app-scroll]')?.scrollTo({ top: 0 });
  };
  const next = () => {
    if (problems[step]) setAsked(true);
    else show(step + 1);
  };

  /** Saves the guest first, once: a second try of the booking uses the guest saved by the first. */
  const guestId = async (): Promise<string> => {
    const typed = { name: draft.name.trim(), phone: draft.phone.trim() || null, email: draft.email.trim() || null, nationality: draft.nationality.trim() || null };
    if (!draft.guest) {
      const guest = await deskApi.addGuest(typed);
      setDraft((current) => ({ ...current, guest, isNew: false }));
      return guest.id;
    }
    const { guest } = draft;
    const changes = Object.fromEntries(Object.entries(typed).filter(([key, value]) => (guest[key as keyof typeof typed] ?? null) !== value)) as Record<string, string | null>;
    if (Object.keys(changes).length > 0 && can('guest.update')) {
      const saved = await deskApi.updateGuest(guest.id, changes);
      setDraft((current) => ({ ...current, guest: { ...guest, ...saved, pastStays: guest.pastStays } }));
    }
    return guest.id;
  };

  const save = (kind: BookingKind, holdUntil?: string) => run(async (overrideReason) => {
    const price = pricing!;
    const { type, offer, rooms } = price;
    const people = (total: number, index: number) => Math.floor(total / rooms) + (index < total % rooms ? 1 : 0);
    const payment = paymentOf(draft, price);
    const firm = kind === 'BOOKING';
    const reasons = [price.belowFloor && draft.price?.reason.trim(), firm && draft.guarantee === 'ADVANCE' && Number(payment.amount) < price.advance - 0.005 && draft.shortReason.trim(), overrideReason].filter(Boolean);
    const company = draft.company.trim();
    const byCompany = draft.roomBillTo === 'To Company' || draft.extrasBillTo === 'To Company';
    const row = await deskApi.create({
      kind, guestId: await guestId(), checkIn: draft.checkIn, checkOut: draft.checkOut,
      rooms: Array.from({ length: rooms }, (_, index) => ({
        roomCategoryId: type.id, adults: people(Number(draft.adults), index), children: people(Number(draft.children), index),
        nightlyRate: price.nightly, ratePlan: offer.planName, mealPlan: offer.mealPlan,
        ...(index === 0 && draft.room && draft.room.type === type.name && !type.full ? { roomNumber: draft.room.number } : {}),
      })),
      bookingSource: draft.source, bookingMode: draft.partner.trim() || draft.mode || undefined,
      referenceId: draft.reference.trim() || undefined, checkInTime: draft.arrivalTime || undefined, ratePlanId: offer.planId,
      visitReason: draft.reason || undefined, bookerName: (draft.forOther && draft.booker.trim()) || undefined,
      specialRequests: draft.requests.trim() || undefined, internalNotes: draft.note.trim() || undefined,
      billing: { billToCompany: byCompany, companyName: company || undefined, companyGst: draft.gst.trim() || undefined, roomBillTo: draft.roomBillTo, extrasBillTo: draft.extrasBillTo },
      ...(firm ? { guarantee: draft.guarantee!, termsTold: true } : {}),
      ...(firm && draft.guarantee === 'ADVANCE' ? { advancePayments: [{ amount: Number(payment.amount), method: payment.method, reference: payment.reference.trim() || undefined }] } : {}),
      ...(holdUntil ? { holdUntil } : {}),
      ...(reasons.length > 0 ? { overrideReason: reasons.join('. ') } : {}),
      idempotencyKey: bookingKey,
    });
    onMade(row);
  });

  /** A hold, a quote and the waitlist need a room, a price and a guest, but no payment. */
  const aside = (action: () => void) => {
    const missing = roomProblem ? 0 : guestProblem(draft) ? 1 : null;
    if (missing === null) return action();
    show(missing);
    setAsked(true);
  };
  const asideProblem = step === 0 ? roomProblem : problems[step];
  const roomGone = /already booked|not free|free for these dates|is held|is blocked|taken/i.test(error);

  return (
    <div className="pms-page gap-4">
      <PageHead title="New booking" subtitle={STEPS[step]}>
        <Button variant="secondary" onClick={() => go({ view: 'front-desk' })}>Leave without saving</Button>
      </PageHead>
      <ol className="no-scrollbar flex gap-2 overflow-x-auto" aria-label="Steps">
        {STEPS.map((name, index) => (
          <li key={name} className="flex-none sm:flex-1">
            <button
              type="button" disabled={index > reach} aria-current={index === step ? 'step' : undefined} onClick={() => show(index)}
              className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-body ${index === step ? 'border-primary bg-surface font-bold text-ink' : index <= reach ? 'cursor-pointer border-border bg-surface text-ink' : 'cursor-not-allowed border-border bg-muted-surface text-ink-secondary'}`}
            >
              <span className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-label font-bold ${index === step ? 'bg-primary text-primary-foreground' : 'border border-border'}`}>
                {index < step && !problems[index] ? <Lucide.Check size={13} aria-label="done" /> : index + 1}
              </span>
              <span className={`whitespace-nowrap ${index === step ? '' : 'max-sm:sr-only'}`}>{name}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {step === 0 ? <StepRooms draft={draft} set={set} offers={offers.data} error={offers.error} pricing={pricing} />
            : step === 1 ? <StepGuest draft={draft} set={set} />
              : !pricing ? <StepNotice tone="info" text={offers.error ?? 'Reading the price…'} />
                : step === 2 ? <StepPayment draft={draft} set={set} pricing={pricing} releaseTime={offers.data!.releaseTime} />
                  : <StepCheck draft={draft} set={set} pricing={pricing} onGo={show} />}
        </div>
        <PricePanel draft={draft} pricing={pricing} step={step}>
          {asked && asideProblem ? <StepNotice tone="warning" text={asideProblem} /> : null}
          {error ? <StepNotice tone="danger" text={error} /> : null}
          {error && roomGone ? <Button variant="secondary" className="w-full justify-center" onClick={() => { setError(''); offers.refresh(); set({ picked: '', room: null }); show(0); }}>See other rooms</Button> : null}
          {full && !roomProblem ? (
            <Button variant="primary" className="w-full justify-center" disabled={busy} onClick={() => aside(() => void save('WAITLIST'))}>{busy ? 'Saving…' : 'Put on the waitlist'}</Button>
          ) : step < 3 ? (
            <Button variant="primary" className="w-full justify-center" onClick={next}>Next: {STEPS[step + 1]}</Button>
          ) : (
            <Button variant="primary" className="w-full justify-center" disabled={busy || firstOpen >= 0} onClick={() => void save('BOOKING')}>{busy ? 'Saving…' : 'Confirm booking'}</Button>
          )}
          {full && !roomProblem ? null : <Button variant="secondary" className="w-full justify-center" disabled={busy} onClick={() => aside(() => setHolding(true))}>Keep on hold</Button>}
          <Button variant="secondary" className="w-full justify-center" disabled={busy} onClick={() => aside(() => void save('QUOTE'))}>Save as a quote</Button>
          {step > 0 ? <Button variant="link" className="justify-center" onClick={() => show(step - 1)}>Back</Button> : null}
        </PricePanel>
      </div>
      {holding && offers.data ? <HoldDialog hold={offers.data.hold} onClose={() => setHolding(false)} onHold={(until) => { setHolding(false); void save('HOLD', until); }} /> : null}
      {dialog}
    </div>
  );
}

/** The price, always in view: beside the steps on a wide screen, under them on a phone. */
function PricePanel({ draft, pricing, step, children }: { draft: BookingDraft; pricing: Pricing | null; step: number; children: ReactNode }) {
  const now = step >= 2 && draft.guarantee === 'ADVANCE' && pricing ? Number(paymentOf(draft, pricing).amount) || 0 : 0;
  return (
    <Card className="lg:sticky lg:top-4">
      <h2 className="text-title font-bold text-ink">Your booking</h2>
      <p className="mt-1 text-label text-ink-secondary">{draft.checkIn && draft.checkOut > draft.checkIn ? stayText(draft) : 'Choose the dates'}</p>
      {pricing ? (
        <dl className="mt-3 flex flex-col gap-2 border-t border-divider pt-3" aria-live="polite">
          <p className="text-body font-semibold text-ink">{pricing.rooms > 1 ? `${pricing.rooms} × ` : ''}{pricing.type.name}</p>
          <p className="-mt-2 text-label text-ink-secondary">{pricing.offer.planName} · {pricing.offer.mealName}</p>
          <Line label={`${plural(pricing.nights, 'night')}${pricing.rooms > 1 ? ` × ${pricing.rooms}` : ''} at ${rupees(pricing.nightly)}`}>{rupees(pricing.roomTotal)}</Line>
          <Line label={`GST ${pricing.taxPercent}%`}>{rupees(pricing.tax)}</Line>
          <div className="border-t border-divider pt-2"><Line label="Total" strong>{rupees(pricing.total)}</Line></div>
          {now > 0 ? <><Line label="Advance now">{rupees(now)}</Line><Line label="To pay at the hotel">{rupees(Math.max(0, pricing.total - now))}</Line></> : null}
          <Line label="Room number">{draft.room && draft.room.type === pricing.type.name ? draft.room.number : 'Chosen before arrival'}</Line>
          {step > 0 && draft.name ? <Line label="Guest">{draft.name}</Line> : null}
        </dl>
      ) : <p className="mt-3 border-t border-divider pt-3 text-body text-ink-secondary">Choose a room to see the price.</p>}
      <div className="mt-4 flex flex-col gap-2">{children}</div>
    </Card>
  );
}

function HoldDialog({ hold, onHold, onClose }: { hold: Offers['hold']; onHold: (until: string) => void; onClose: () => void }) {
  const [until, setUntil] = useState(() => hotelClock(hold.usual));
  return (
    <Modal
      open onClose={onClose} title="Keep the room on hold"
      footer={<><Button variant="secondary" onClick={onClose}>Go back</Button><Button variant="primary" disabled={!until} onClick={() => onHold(fromHotelClock(until))}>Keep on hold</Button></>}
    >
      <div className="flex flex-col gap-3">
        <p className="text-body text-ink-secondary">The room is kept for the guest until this time. Then it is free again by itself.</p>
        <Field label="Hold until" hint={`Usually ${when(hold.usual)}, at the latest ${when(hold.latest)}`}>
          <TextField type="datetime-local" min={`${hotelToday()}T00:00`} max={hotelClock(hold.latest)} value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
