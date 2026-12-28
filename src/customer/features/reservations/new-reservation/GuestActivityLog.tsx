import { Fragment, useCallback, useId, useState, type ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { CardSkeleton } from '../../../../shared/components/feedback/Skeleton';
import { Button } from '../../../../shared/components/ui/primitives';
import { clockTime, dayName, roleName } from '../../../../shared/features/activity-log/activityMeta';
import { auditApi, type ActivityDetail, type AuditEventRow } from '../../../../shared/services/auditApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { formatINR } from '../../../../shared/utils/currency';
import type { BadgeTone } from '../../../../shared/utils/status';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { showDate } from '../../../../shared/utils/date';
import { paymentIdOf } from './data';

/** The events a guest's history can hold, in the words of the desk. */
const EVENTS: Record<string, [label: string, Icon: LucideIcon, tone: BadgeTone]> = {
  'guest.create': ['Guest added', Lucide.UserPlus, 'success'],
  'guest.update': ['Guest profile updated', Lucide.UserPen, 'info'],
  'reservation.create': ['Reservation created', Lucide.CalendarPlus, 'success'],
  'reservation.update': ['Reservation updated', Lucide.Pencil, 'info'],
  'reservation.room-change': ['Room changed', Lucide.BedDouble, 'info'],
  'reservation.confirm': ['Reservation confirmed', Lucide.CalendarCheck, 'success'],
  'reservation.hold': ['Hold', Lucide.Hourglass, 'info'],
  'reservation.release': ['Let go by itself', Lucide.TimerOff, 'warning'],
  'reservation.cancel': ['Reservation cancelled', Lucide.CalendarX, 'danger'],
  'reservation.no-show': ['Marked as no-show', Lucide.UserX, 'danger'],
  'stay.check-in': ['Checked in', Lucide.LogIn, 'success'],
  'stay.check-out': ['Checked out', Lucide.LogOut, 'neutral'],
  'folio.payment': ['Payment recorded', Lucide.Wallet, 'success'],
  'payment.record': ['Payment recorded', Lucide.Wallet, 'success'],
  'payment.refund': ['Payment refunded', Lucide.Undo2, 'warning'],
  'folio.charge': ['Charge added to the folio', Lucide.ReceiptText, 'info'],
  'folio.reverse': ['Folio charge reversed', Lucide.Undo2, 'warning'],
  'folio.settle': ['Folio settled', Lucide.CircleCheck, 'success'],
  'folio.reopen': ['Folio reopened', Lucide.LockOpen, 'warning'],
  'invoice.issue': ['Invoice issued', Lucide.FileText, 'info'],
};

const TONE: Record<BadgeTone, string> = {
  success: 'bg-success-bg text-success-text',
  info: 'bg-info-bg text-info-text',
  warning: 'bg-warning-bg text-warning-text',
  danger: 'bg-danger-bg text-danger-text',
  neutral: 'bg-subtle text-ink-secondary',
};

const PAGE = 10;

/** `room.move` as "Room move", for an event this screen has no words for yet. */
const plainName = (action: string) => {
  const words = action.replace(/[._-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function shown(kind: ActivityDetail['kind'], value: string | null | undefined): string {
  if (value === null || value === undefined) return 'None';
  if (kind === 'money') return formatINR(Number(value));
  // Midday, so the reader's own time zone cannot move the day.
  if (kind === 'date') return showDate(value);
  return value;
}

/** One line of an entry's details; a change shows what it was before. */
function Fact({ label, from, children }: { label: string; from?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-3 text-label">
      <dt className="break-words text-ink-secondary">{label}</dt>
      <dd className="tnum min-w-0 break-words text-ink">
        {from !== undefined ? (
          <>
            <span className="text-ink-secondary line-through">{from}</span>
            <Lucide.ArrowRight size={14} aria-label="changed to" className="mx-1 inline-block align-[-1px] text-ink-secondary" />
          </>
        ) : null}
        <span className="font-medium">{children}</span>
      </dd>
    </div>
  );
}

function Entry({ row }: { row: AuditEventRow }) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const [label, Icon, tone] = EVENTS[row.action] ?? [plainName(row.action), Lucide.History, 'neutral' as const];
  const changes = row.changes ?? [];
  const bookingId = row.reference ?? '';
  const payments = (row.payments ?? []).map((payment) => ({ ...payment, id: paymentIdOf(bookingId, payment.number) }));
  // For these the note ("Changed: Dates 23 Dec → 25 Dec", "500.00 · Cash") only repeats what the details say in full.
  const repeats = /^reservation\.(create|update|room-change)$/.test(row.action) ? changes.length > 0 : /^payment\./.test(row.action) && payments.length > 0;
  const role = row.actorRole ? roleName(row.actorRole) : null;
  return (
    <li>
      <Button
        variant="bare"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-start gap-2 rounded-control text-left hover:bg-subtle"
      >
        <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-full ${TONE[tone]}`}>
          <Icon size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-label font-medium text-ink">{label}</span>
          {row.guestCode ? <span className="tnum block break-words text-label text-ink">Guest {row.guestCode}</span> : null}
          {bookingId ? <span className="tnum block break-words text-label text-ink">Booking {bookingId}</span> : null}
          {payments.length > 0 ? <span className="tnum block break-words text-label text-ink">Payment {payments.map((payment) => payment.id).join(', ')}</span> : null}
          <span className="tnum block break-words text-label text-ink-secondary">{[row.at ? clockTime(row.at) : row.createdAt, row.actorName].filter(Boolean).join(' · ')}</span>
        </span>
        <Lucide.ChevronDown size={16} aria-hidden="true" className={`mt-0.5 flex-none text-ink-secondary transition-transform ${open ? 'rotate-180' : ''}`} />
      </Button>
      {open ? (
        <dl id={detailsId} className="pms-panel pms-panel-sunken mt-1 flex flex-col gap-1">
          <Fact label="Date and time">{row.createdAt}</Fact>
          {row.actorName ? <Fact label="Done by">{row.actorName}{role ? ` (${role})` : ''}</Fact> : null}
          {row.guestCode ? <Fact label="Guest ID">{row.guestCode}</Fact> : null}
          {bookingId ? <Fact label="Booking ID">{bookingId}</Fact> : null}
          {payments.map((payment) => (
            <Fragment key={payment.id}>
              <Fact label="Payment ID">{payment.id}</Fact>
              <Fact label={Number(payment.amount) < 0 ? 'Amount refunded' : 'Amount'}>{formatINR(Math.abs(Number(payment.amount)))}</Fact>
              <Fact label="Payment mode">{payment.method}</Fact>
              {payment.reference ? <Fact label="Payment reference">{payment.reference}</Fact> : null}
            </Fragment>
          ))}
          {row.reason && !repeats ? <Fact label="Note">{row.reason}</Fact> : null}
          {changes.map((change) => (
            <Fact key={change.label} label={change.label} from={change.from === undefined ? undefined : shown(change.kind, change.from)}>{shown(change.kind, change.to)}</Fact>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

/** Everything on record for the guest and their bookings, newest first. An entry opens to show its details. */
export function GuestActivityLog({ guestId, readAgain }: {
  guestId: string | null;
  /** The state of the booking on screen: when it changes, such as after check-in, the log is read again. */
  readAgain?: string;
}) {
  const [limit, setLimit] = useState(PAGE);
  const loadActivity = useCallback(async () => (guestId ? (await auditApi.forGuest(guestId)).rows : []), [guestId]);
  const activity = useApiResource(loadActivity, [guestId, readAgain]);

  const rows = activity.data ?? [];
  const days: Array<{ day: string; rows: AuditEventRow[] }> = [];
  for (const row of rows.slice(0, limit)) {
    const day = row.at ? dayName(row.at) : '';
    const last = days.at(-1);
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, rows: [row] });
  }

  return (
    <Card className="flex flex-col gap-2" role="region" aria-label="Activity log">
      <CardTitle
        title="Activity log"
        action={guestId && activity.data ? <span className="tnum text-label text-ink-secondary">{rows.length} {rows.length === 1 ? 'entry' : 'entries'}</span> : undefined}
      />

      {!guestId ? (
        <p className="text-label text-ink-secondary">Select or add a guest to see their activity</p>
      ) : activity.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load activity: {activity.error}</p>
      ) : activity.loading && !activity.data ? (
        <CardSkeleton lines={3} label="Loading activity" />
      ) : rows.length === 0 ? (
        <p className="text-label text-ink-secondary">No activity recorded for this guest yet</p>
      ) : (
        <>
          {days.map((group) => (
            <div key={group.day} className="flex flex-col gap-2">
              {group.day ? <h4 className="text-body font-medium text-ink-secondary">{group.day}</h4> : null}
              <ol className="flex flex-col gap-2">
                {group.rows.map((row) => <Entry key={row.id} row={row} />)}
              </ol>
            </div>
          ))}
          {rows.length > limit ? (
            <Button variant="secondary" type="button" onClick={() => setLimit((value) => value + PAGE)}>
              Show older ({rows.length - limit})
            </Button>
          ) : null}
        </>
      )}
    </Card>
  );
}
