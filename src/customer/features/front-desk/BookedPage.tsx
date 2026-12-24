import * as Lucide from 'lucide-react';
import { Card, CardTitle } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import type { NavTarget } from '../../../shared/config/navigation';
import type { Booking } from '../../../shared/services/deskApi';
import { GuaranteeTag, Line, StatusTag } from './DeskParts';
import { day, freeUntil, guestsText, needsRoom, planText, roomText, rupees, stayText, when } from './deskText';
import { printRegistrationCard } from './registrationCard';

const HEADING: Record<string, (code: string) => string> = {
  DRAFT: (code) => `${code} is on hold`,
  QUOTE: (code) => `Quote ${code} is saved`,
  WAITLIST: (code) => `${code} is on the waitlist`,
};

/** What will happen to the booking from here, only as far as the hotel's system really does it. */
function nextThings(row: Booking): string[] {
  const until = row.releaseAt ? when(row.releaseAt) : null;
  if (row.status === 'DRAFT') return [`${until ? `The room is kept until ${until}, then it is free again by itself` : 'The room is kept until someone releases it'}.`, 'An advance or another guarantee makes it a firm booking.'];
  if (row.status === 'QUOTE') return ['A quote keeps no room.', ...(until ? [`The price is good until ${until}.`] : []), 'When the guest agrees, open Holds and Waitlist and press Make booking.'];
  if (row.status === 'WAITLIST') return ['The waitlist keeps no room.', 'When a room comes free, the guest is marked in Holds and Waitlist. Call them, then press Book now.'];
  return [
    ...(until ? [`Without a guarantee the room is let go ${until}, unless the guest is here or is coming late.`] : []),
    needsRoom(row) ? 'A room number is chosen before arrival, in Rooms for Arrivals.' : `Room ${roomText(row).main} is chosen.`,
    `On ${day(row.checkIn)} the booking is under Arrivals on the front desk.`,
    'At check-in the guest shows an ID and signs the registration card.',
  ];
}

export function BookedPage({ row, go, onAnother }: { row: Booking; go: (target: NavTarget) => void; onAnother: () => void }) {
  const firm = row.status === 'CONFIRMED';
  return (
    <div className="pms-page gap-4">
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-full ${firm ? 'bg-success-bg text-success-text' : 'bg-info-bg text-info-text'}`}>
            {firm ? <Lucide.Check size={22} aria-hidden="true" /> : <Lucide.Hourglass size={20} aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink" role="status">{HEADING[row.status]?.(row.bookingCode) ?? `Booking ${row.bookingCode} is confirmed`}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-body text-ink-secondary">{row.guestName} <StatusTag status={row.status} /> <GuaranteeTag row={row} /></p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => go({ view: 'booking', focusId: row.id })}>Open the booking</Button>
          {firm ? <Button variant="secondary" icon={<Lucide.Printer size={14} />} onClick={() => printRegistrationCard(row)}>Print registration card</Button> : null}
          <Button variant="secondary" onClick={onAnother}>Make another booking</Button>
          <Button variant="secondary" onClick={() => go({ view: 'front-desk' })}>Back to the front desk</Button>
        </div>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={Lucide.ListOrdered} title="What happens next" />
          <ol className="flex flex-col gap-3">
            {nextThings(row).map((text) => <li key={text} className="flex gap-2.5 text-body text-ink"><Lucide.Circle size={9} className="mt-1.5 flex-none text-ink-muted" aria-hidden="true" />{text}</li>)}
          </ol>
        </Card>
        <Card>
          <CardTitle icon={Lucide.FileText} title="Tell the guest" subtitle="Nothing is sent by itself yet" />
          <dl className="flex flex-col gap-2">
            <Line label="Booking number">{row.bookingCode}</Line>
            <Line label="Stay">{stayText(row)}</Line>
            <Line label="Room">{roomText(row).type}</Line>
            <Line label="Price">{planText(row)}</Line>
            <Line label="Guests">{guestsText(row)}</Line>
            <Line label="Total with GST">{rupees(row.totalAmount)}</Line>
            {Number(row.paid) > 0 ? <Line label="Paid">{rupees(row.paid)}</Line> : null}
            {firm ? <Line label="To pay at the hotel">{rupees(row.balance)}</Line> : null}
            {row.terms ? <Line label="Cancelling">{freeUntil(row.terms) ? `Free until ${freeUntil(row.terms)}, then ${row.terms.late}` : row.terms.late}</Line> : null}
          </dl>
        </Card>
      </div>
    </div>
  );
}
