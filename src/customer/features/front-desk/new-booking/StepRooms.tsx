import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle, Badge } from '../../../../shared/components/ui/display';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import type { Offers, OfferType } from '../../../../shared/services/deskApi';
import { useAuth } from '../../../../shared/features/auth/AuthContext';
import { StepNotice } from '../../reservations/StayStepParts';
import { freeUntil, hotelToday, plural, rupees, SOURCES } from '../deskText';
import { stayProblem, type BookingDraft, type Pricing } from './draft';

const SHOWN = 4;

export function StepRooms({ draft, set, offers, error, pricing }: {
  draft: BookingDraft; set: (changes: Partial<BookingDraft>) => void; offers: Offers | null; error: string | null; pricing: Pricing | null;
}) {
  const source = SOURCES.find((item) => item.value === draft.source)!;
  const problem = stayProblem(draft);
  // A price belongs to the stay it was asked for: new dates or guests start again.
  const stay = (changes: Partial<BookingDraft>) => set({ ...changes, price: null, payment: null });
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle icon={Lucide.CalendarDays} title="Dates and guests" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Field label="Arrival" className="col-span-1 md:col-span-2">
            <TextField type="date" min={hotelToday()} value={draft.checkIn} onChange={(e) => stay({ checkIn: e.target.value })} />
          </Field>
          <Field label="Departure" className="col-span-1 md:col-span-2">
            <TextField type="date" min={draft.checkIn} value={draft.checkOut} onChange={(e) => stay({ checkOut: e.target.value })} />
          </Field>
          <div className="col-span-2 grid grid-cols-3 gap-3">
            <Field label="Adults"><TextField type="number" min={1} max={20} value={draft.adults} onChange={(e) => stay({ adults: e.target.value })} /></Field>
            <Field label="Children"><TextField type="number" min={0} max={20} value={draft.children} onChange={(e) => stay({ children: e.target.value })} /></Field>
            <Field label="Rooms"><TextField type="number" min={1} max={20} value={draft.rooms} onChange={(e) => stay({ rooms: e.target.value, room: null })} /></Field>
          </div>
          <Field label="Booked through" className="col-span-2">
            <SelectField value={draft.source} onChange={(e) => stay({ source: e.target.value, mode: SOURCES.find((item) => item.value === e.target.value)!.modes[0] ?? '', partner: '', guarantee: null })}>
              {SOURCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </SelectField>
          </Field>
          {source.modes.length > 0 ? (
            <Field label={draft.source === 'Direct' ? 'How' : 'Which one'} className="col-span-2">
              <SelectField value={draft.mode} onChange={(e) => set({ mode: e.target.value })}>
                {source.modes.map((mode) => <option key={mode} value={mode}>{mode === 'Walkin' ? 'Walk-in' : mode}</option>)}
              </SelectField>
            </Field>
          ) : (
            <Field label="Company or agent" className="col-span-2">
              <TextField maxLength={100} value={draft.partner} onChange={(e) => set({ partner: e.target.value, ...(draft.source === 'Corp' ? { company: e.target.value } : {}) })} />
            </Field>
          )}
        </div>
        {problem ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{problem}</p> : null}
        {draft.room ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-label text-ink-secondary">
            <Lucide.BedDouble size={14} aria-hidden="true" /> Room {draft.room.number} from the calendar goes with this booking.
            <Button variant="link" onClick={() => set({ room: null })}>Any room of the type</Button>
          </p>
        ) : null}
      </Card>

      {problem ? null : error ? <StepNotice tone="danger" text={error} /> : !offers ? <p role="status" className="py-6 text-center text-body text-ink-secondary">Looking for free rooms…</p> : (
        <div role="group" aria-label="Room types" className="flex flex-col gap-3">
          {offers.types.length === 0 ? <StepNotice tone="info" text="This hotel has no room types yet. Add them in Settings." /> : null}
          {[...offers.types].sort((a, b) => Number(!!a.tooSmall) - Number(!!b.tooSmall) || Number(!!a.full) - Number(!!b.full)).map((type) => (
            <TypeCard key={type.id} type={type} picked={draft.picked} dim={!!draft.room && draft.room.type !== type.name} onPick={(id) => set({ picked: id, price: null, payment: null, guarantee: null, room: draft.room?.type === type.name ? draft.room : null })} />
          ))}
        </div>
      )}
      {pricing && offers ? <PriceChange draft={draft} set={set} pricing={pricing} floor={offers.priceFloorPercent} /> : null}
    </div>
  );
}

function TypeCard({ type, picked, dim, onPick }: { type: OfferType; picked: string; dim: boolean; onPick: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const chosen = type.offers.findIndex((offer) => picked === `${type.id}|${offer.key}`);
  const shown = all || chosen >= SHOWN ? type.offers : type.offers.slice(0, SHOWN);
  const dayPrice = (meal: string) => Number(type.offers.find((offer) => offer.planId === null && offer.mealPlan === meal)?.nightly ?? 0);
  return (
    <section aria-label={type.name} className={`pms-card min-w-0 p-4 ${type.tooSmall ? 'opacity-60' : dim ? 'opacity-80' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-title font-bold text-ink">{type.name}</h3>
          <p className="text-label text-ink-secondary">{[type.sleeps && `Sleeps ${type.sleeps}`, type.description].filter(Boolean).join(' · ')}</p>
        </div>
        <Badge size="sm" tone={type.tooSmall ? 'neutral' : type.full ? 'danger' : 'success'}>
          {type.tooSmall ? 'Too small' : type.full ? 'Full' : `${plural(type.free, 'room')} free`}
        </Badge>
      </div>
      {type.tooSmall ? <p className="mt-2 text-body text-ink-secondary">{type.tooSmall}</p> : type.offers.length === 0 ? (
        <p className="mt-2 text-body text-ink-secondary">No price is saved for this room type. Set it in Rate Management.</p>
      ) : (
        <>
          {type.full ? <p className="mt-2 text-body text-ink-secondary">{type.full} Pick a price to put the guest on the waitlist or save a quote.</p> : null}
          <ul className="mt-3 divide-y divide-divider border-t border-divider">
            {shown.map((offer) => {
              const id = `${type.id}|${offer.key}`;
              const usual = dayPrice(offer.mealPlan);
              const less = offer.planId && usual > 0 ? Math.round((1 - Number(offer.nightly) / usual) * 100) : 0;
              return (
                <li key={id}>
                  <label className={`flex cursor-pointer items-start gap-3 px-1 py-3 ${picked === id ? 'bg-muted-surface' : ''}`}>
                    <input type="radio" name="offer" className="mt-1 flex-none accent-[var(--color-primary)]" checked={picked === id} onChange={() => onPick(id)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">
                        {offer.planName} · {offer.mealName}
                        {less > 0 ? <Badge size="sm" tone="success">{less}% less</Badge> : null}
                      </span>
                      <span className="block text-label text-ink-secondary">
                        {!offer.refundable ? 'Not refundable.' : freeUntil(offer.terms) ? `Free to cancel until ${freeUntil(offer.terms)}.` : offer.terms.cancel} {offer.advanceRule === 'NONE' ? 'No advance needed.' : `Advance: ${offer.advanceText.toLowerCase()}.`}
                      </span>
                    </span>
                    <span className="flex-none text-right">
                      <span className="tnum block text-body font-bold text-ink">{rupees(offer.nightly)}</span>
                      <span className="block text-label text-ink-secondary">a night</span>
                      <span className="tnum block text-label text-ink-secondary">{rupees(offer.total)} in all</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {type.offers.length > shown.length ? <Button variant="link" className="mt-2" onClick={() => setAll(true)}>Show all {type.offers.length} prices</Button> : null}
        </>
      )}
    </section>
  );
}

function PriceChange({ draft, set, pricing, floor }: { draft: BookingDraft; set: (changes: Partial<BookingDraft>) => void; pricing: Pricing; floor: number }) {
  const { can } = useAuth();
  const mayGoLow = can('reservation.price-override');
  if (!draft.price) {
    return (
      <div>
        <Button variant="secondary" icon={<Lucide.Pencil size={14} />} onClick={() => set({ price: { nightly: String(Number(pricing.offer.nightly)), reason: '' }, payment: null })}>Change price</Button>
      </div>
    );
  }
  return (
    <Card>
      <CardTitle title="Change the price" subtitle={`${pricing.type.name} · the price is ${rupees(pricing.offer.nightly)} a night`} action={<Button variant="secondary" onClick={() => set({ price: null, payment: null })}>Use the hotel's price</Button>} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Price a night, before GST" error={Number(draft.price.nightly) > 0 ? undefined : 'Enter a price above zero.'}>
          <TextField type="number" min={0} step="0.01" value={draft.price.nightly} onChange={(e) => set({ price: { ...draft.price!, nightly: e.target.value }, payment: null })} />
        </Field>
        <Field label="Why?" required={pricing.belowFloor} hint={pricing.belowFloor ? undefined : 'Only needed for a low price'}>
          <TextField maxLength={300} value={draft.price.reason} onChange={(e) => set({ price: { ...draft.price!, reason: e.target.value } })} />
        </Field>
      </div>
      {pricing.belowFloor ? (
        <div className="mt-3"><StepNotice tone={mayGoLow ? 'warning' : 'danger'} text={`This is more than ${floor}% under the hotel's price. ${mayGoLow ? 'You can allow it with a reason.' : 'Only a manager can allow this.'}`} /></div>
      ) : null}
    </Card>
  );
}
