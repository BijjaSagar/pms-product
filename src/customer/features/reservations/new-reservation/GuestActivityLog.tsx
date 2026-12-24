import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { CardSkeleton } from '../../../../shared/components/feedback/Skeleton';
import { SegmentedControl } from '../../../../shared/components/ui/SegmentedControl';
import { Button } from '../../../../shared/components/ui/primitives';
import { clockTime, dayName, roleName } from '../../../../shared/features/activity-log/activityMeta';
import { auditApi, type ActivityDetail, type AuditEventRow } from '../../../../shared/services/auditApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { formatINR } from '../../../../shared/utils/currency';
import type { BadgeTone } from '../../../../shared/utils/status';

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
  neutral: 'bg-muted-surface text-ink-secondary',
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
  if (kind === 'date') return new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return value;
}

function Particulars({ changes }: { changes: ActivityDetail[] }) {
  return (
    <dl className="mt-1.5 flex flex-col gap-1 rounded-xl border border-border bg-page/60 px-2.5 py-2">
      {changes.map((change) => (
        <div key={change.label} className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-2 text-label">
          <dt className="break-words text-ink-secondary">{change.label}</dt>
          <dd className="tnum min-w-0 break-words text-ink">
            {change.from !== undefined ? (
              <>
                <span className="text-ink-secondary line-through">{shown(change.kind, change.from)}</span>
                <Lucide.ArrowRight size={12} aria-label="changed to" className="mx-1 inline-block align-[-1px] text-ink-muted" />
              </>
            ) : null}
            <span className="font-semibold">{shown(change.kind, change.to)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Entry({ row, withReference }: { row: AuditEventRow; withReference: boolean }) {
  const [label, Icon, tone] = EVENTS[row.action] ?? [plainName(row.action), Lucide.History, 'neutral' as const];
  const changes = row.changes ?? [];
  // For these the note ("Changed: Dates 23 Dec → 25 Dec") only repeats what the list below says in full.
  const note = changes.length > 0 && /^reservation\.(create|update|room-change)$/.test(row.action) ? null : row.reason;
  const role = row.actorRole ? roleName(row.actorRole) : null;
  return (
    <li>
      <div className="flex items-start gap-2.5">
        <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-full ${TONE[tone]}`}>
          <Icon size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-label font-semibold text-ink">
            {label}
            {withReference && row.reference ? <span className="tnum font-normal text-ink-secondary"> · {row.reference}</span> : null}
          </p>
          <p className="tnum break-words text-label text-ink-secondary">
            {row.at ? clockTime(row.at) : row.createdAt}
            {row.actorName ? ` · ${row.actorName}` : ''}
            {role ? ` (${role})` : ''}
          </p>
          {note ? <p className="mt-0.5 break-words text-label text-ink">{note}</p> : null}
        </div>
      </div>
      {changes.length > 0 ? <Particulars changes={changes} /> : null}
    </li>
  );
}

/** The selected guest's activity, newest first: the open booking's own, or everything on record for the guest. */
export function GuestActivityLog({ guestId, booking }: {
  guestId: string | null;
  /** The booking on screen. A new status, such as after check-in, reads the log again. */
  booking?: { id: string; code: string; status: string };
}) {
  const [scope, setScope] = useState<'booking' | 'guest'>('booking');
  const [limit, setLimit] = useState(PAGE);
  const loadActivity = useCallback(async () => (guestId ? (await auditApi.forGuest(guestId)).rows : []), [guestId]);
  const activity = useApiResource(loadActivity, [guestId, booking?.status]);

  const all = activity.data ?? [];
  const onlyBooking = Boolean(booking) && scope === 'booking';
  const rows = onlyBooking ? all.filter((row) => row.reservationId === booking!.id || row.reference === booking!.code) : all;
  const days: Array<{ day: string; rows: AuditEventRow[] }> = [];
  for (const row of rows.slice(0, limit)) {
    const day = row.at ? dayName(row.at) : '';
    const last = days.at(-1);
    if (last?.day === day) last.rows.push(row);
    else days.push({ day, rows: [row] });
  }

  return (
    <section aria-label="Activity log" className="min-w-0 bg-surface rounded-3xl border border-border/90 shadow-sm p-3 min-[1440px]:p-5 flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-info-bg text-info-text">
            <Lucide.History size={15} />
          </div>
          <h3 className="min-w-0 flex-1 text-title font-bold text-ink uppercase tracking-wider">Activity Log</h3>
        </div>
        {guestId && activity.data && (
          <span className="flex-none text-micro font-bold px-2 py-0.5 rounded-full bg-muted-surface text-ink">
            {rows.length} {rows.length === 1 ? 'Entry' : 'Entries'}
          </span>
        )}
      </div>

      {guestId && booking ? (
        <SegmentedControl
          label="Whose activity"
          value={scope}
          onChange={(next) => {
            setScope(next);
            setLimit(PAGE);
          }}
          options={[
            { id: 'booking', label: 'This booking', Icon: Lucide.CalendarDays },
            { id: 'guest', label: 'All for guest', Icon: Lucide.User },
          ]}
        />
      ) : null}

      {!guestId ? (
        <p className="text-label text-ink-secondary">Select or add a Guest to see their activity.</p>
      ) : activity.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load activity: {activity.error}</p>
      ) : activity.loading && !activity.data ? (
        <CardSkeleton lines={3} label="Loading activity" />
      ) : rows.length === 0 ? (
        <p className="text-label text-ink-secondary">No activity recorded for this {onlyBooking ? 'booking' : 'Guest'} yet.</p>
      ) : (
        <>
          {days.map((group) => (
            <div key={group.day} className="flex flex-col gap-2.5">
              {group.day ? <h4 className="text-label font-semibold text-ink-secondary">{group.day}</h4> : null}
              <ol className="flex flex-col gap-3.5">
                {group.rows.map((row) => <Entry key={row.id} row={row} withReference={!onlyBooking} />)}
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
    </section>
  );
}
