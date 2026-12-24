import * as Lucide from 'lucide-react';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { Button, Checkbox } from '../../../../shared/components/ui/primitives';
import { freeUntil, GUARANTEE_TAG, plural, rupees, SOURCES, stayText } from '../deskText';
import { paymentOf, type BookingDraft, type Pricing } from './draft';

export function StepCheck({ draft, set, pricing, onGo }: { draft: BookingDraft; set: (changes: Partial<BookingDraft>) => void; pricing: Pricing; onGo: (step: number) => void }) {
  const { offer, type, rooms } = pricing;
  const payment = paymentOf(draft, pricing);
  const source = SOURCES.find((item) => item.value === draft.source)!.label;
  const rows: Array<{ name: string; step: number; main: string; more: Array<string | null | false> }> = [
    { name: 'Stay', step: 0, main: stayText(draft), more: [`${plural(Number(draft.adults), 'adult')}${Number(draft.children) > 0 ? `, children: ${draft.children}` : ''}`, `Booked through ${source}${draft.mode || draft.partner ? ` (${draft.partner || draft.mode})` : ''}`] },
    { name: 'Room', step: 0, main: `${rooms > 1 ? `${rooms} × ` : ''}${type.name}`, more: [`${offer.planName} · ${offer.mealName}`, `${rupees(pricing.nightly)} a night${draft.price ? `, the hotel's price is ${rupees(offer.nightly)}` : ''}`, draft.room ? `Room ${draft.room.number}` : 'Room number: chosen before arrival'] },
    { name: 'Guest', step: 1, main: draft.name, more: [[draft.phone, draft.email].filter(Boolean).join(' · '), draft.arrivalTime && `Comes at about ${draft.arrivalTime}`, draft.forOther && draft.booker && `Booked by ${draft.booker}`, draft.requests && `Asks for: ${draft.requests}`] },
    {
      name: 'Payment', step: 2, main: draft.guarantee === 'ADVANCE' ? `${rupees(payment.amount)} now by ${payment.method}` : draft.guarantee ? GUARANTEE_TAG[draft.guarantee].label : '',
      more: [draft.guarantee === 'COMPANY' && draft.company, draft.guarantee === 'CHANNEL' && `Channel booking ${draft.reference}`, `${rupees(pricing.total - (draft.guarantee === 'ADVANCE' ? Number(payment.amount) : 0))} left to pay`],
    },
    { name: 'Cancellation', step: 2, main: freeUntil(offer.terms) ? `Free until ${freeUntil(offer.terms)}` : offer.terms.late, more: [freeUntil(offer.terms) && `After that: ${offer.terms.late}`, `Does not arrive: ${offer.terms.noShow}`] },
  ];
  return (
    <Card>
      <CardTitle icon={Lucide.ListChecks} title="Check with the guest" />
      <dl className="divide-y divide-divider">
        {rows.map((row) => (
          <div key={row.name} className="flex items-start gap-3 py-3 first:pt-0">
            <dt className="w-24 flex-none text-label font-semibold text-ink-secondary">{row.name}</dt>
            <dd className="min-w-0 flex-1">
              <p className="break-words text-body font-semibold text-ink">{row.main}</p>
              {row.more.filter(Boolean).map((text) => <p key={String(text)} className="break-words text-label text-ink-secondary">{text}</p>)}
            </dd>
            <Button variant="link" aria-label={`Change ${row.name.toLowerCase()}`} onClick={() => onGo(row.step)}>Change</Button>
          </div>
        ))}
      </dl>
      <div className="mt-3 rounded-xl border border-border bg-muted-surface p-3">
        <Checkbox checked={draft.told} onChange={(e) => set({ told: e.target.checked })} label="I told the guest the price and the cancellation rule" />
      </div>
    </Card>
  );
}
