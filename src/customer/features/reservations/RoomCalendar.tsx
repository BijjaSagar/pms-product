import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Lucide from 'lucide-react';
import { toast } from '../../../shared/utils/toast';
import type { NavTarget } from '../../../shared/config/navigation';
import { IconButton } from '../../../shared/components/ui/primitives';
import type { CalendarReservation, CalendarRoom, DragState, ProposedReservationChange, ReservationStatus as CalendarReservationStatus } from './room-calendar/types';
import {
  addDaysToIso,
  countNights,
  daysBetween,
  formatCalendarDate,
  loadCalendarRooms,
  toCalendarReservations,
} from './room-calendar/calendarData';
import { UNASSIGNED_TYPE_NAME } from '../../../shared/mocks/store';
import { validateReservationMove } from './room-calendar/validation';
import { ReservationChangeDialog } from './room-calendar/ReservationChangeDialog';
import type { ReservationFilters } from './reservationFilters';
import { forgetSavedBooking, peekSavedBooking } from './savedBooking';
import { matchesStatusFilter } from './reservationStatusFilters';
import { stayOverlapsRange } from './reservationDateRange';
import { CellActionMenu, type CellAction } from './room-calendar/CellActionMenu';
import { CellNoteModal, type CellHoldKind } from './room-calendar/CellNoteModal';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import { StayStepDialog } from './StayStepControls';
import { AllowWithReasonDialog } from './StayStepParts';
import { needsReason, withoutHint } from './stayStep';
import { stayStepOf, type StayStep } from './stayStep';
import { CloseBookingDialog } from './CloseBookingDialog';
import { DistributionStatusPopover } from './room-calendar/DistributionStatusPopover';
import { DayLogButton } from './day-log/DayLogButton';
import { DayNoteModal } from './day-log/DayNoteModal';
import { DayEnquiriesModal } from './day-log/DayEnquiriesModal';
import { dayLogApi, type DayLogSummaryRow } from '../../../shared/services/dayLogApi';
import { holidayApi } from '../../../shared/services/holidayApi';
import { todayIso } from '../../../shared/utils/date';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { roomHoldApi, type RoomHoldRow } from '../../../shared/services/roomHoldApi';

// ================= ROOM CALENDAR: 10-DAY VIEW =================
const DAYS_IN_VIEW = 10;
const PAGE_SIZE = 200; // the most the data layer returns at once
const ROOM_COL_WIDTH = 108; // sticky room column
const MIN_DAY_WIDTH = 84; // below this width the view scrolls sideways instead of shrinking
const AVAIL_ROW_HEIGHT = 32;
const ROW_HEIGHT = 56; // drag maths uses this to map vertical movement to rooms
const BAR_INSET = 3; // gap between a booking bar and the day lines it spans

type DragType = 'move' | 'resize-start' | 'resize-end';

const RESERVATION_BAR_TONES: Record<
  CalendarReservationStatus,
  { background: string; color: string; border: string; accent: string }
> = {
  Confirmed: {
    background: 'var(--color-success-bg)',
    color: 'var(--color-success-text)',
    border: 'var(--color-success-border)',
    accent: 'var(--color-success-text)',
  },
  'Checked-in': {
    background: 'var(--color-info-bg)',
    color: 'var(--color-info-text)',
    border: 'var(--color-info-border)',
    accent: 'var(--color-info-text)',
  },
  Pending: {
    background: 'var(--color-warning-bg)',
    color: 'var(--color-warning-text)',
    border: 'var(--color-warning-border)',
    accent: 'var(--color-warning-text)',
  },
  Tentative: {
    background: 'var(--color-warning-bg)',
    color: 'var(--color-warning-text)',
    border: 'var(--color-warning-border)',
    accent: 'var(--color-warning-text)',
  },
  'Checked-out': {
    background: 'var(--color-neutral-bg)',
    color: 'var(--color-neutral-text)',
    border: 'var(--color-neutral-border)',
    accent: 'var(--color-neutral-text)',
  },
  Cancelled: {
    background: 'var(--color-danger-bg)',
    color: 'var(--color-danger-text)',
    border: 'var(--color-danger-border)',
    accent: 'var(--color-danger-text)',
  },
  'No-show': {
    background: 'var(--color-danger-bg)',
    color: 'var(--color-danger-text)',
    border: 'var(--color-danger-border)',
    accent: 'var(--color-danger-text)',
  },
};

/** Where a bar sits inside the visible week, or null when the stay is entirely outside it. */
function barGeometry(
  checkIn: string,
  checkOut: string,
  firstDay: string,
  horizonEnd: string,
  dayWidth: number
) {
  if (checkOut <= firstDay || checkIn >= horizonEnd) return null;
  const startedBefore = checkIn < firstDay;
  const endsAfter = checkOut > horizonEnd;
  const visibleStart = startedBefore ? firstDay : checkIn;
  const visibleEnd = endsAfter ? horizonEnd : checkOut;
  return {
    left: daysBetween(firstDay, visibleStart) * dayWidth + BAR_INSET,
    width: Math.max(32, daysBetween(visibleStart, visibleEnd) * dayWidth - BAR_INSET * 2),
    startedBefore,
    endsAfter,
  };
}

/** Where a stay ends on the calendar: a guest who has not left yet still has the room today. */
function shownCheckOut(res: CalendarReservation): string {
  if (res.status !== 'Checked-in') return res.checkOutDate;
  const today = todayIso();
  return res.checkOutDate <= today ? addDaysToIso(today, 1) : res.checkOutDate;
}

const isOverdue = (res: CalendarReservation) => res.status === 'Checked-in' && res.checkOutDate < todayIso();
/** How much of today's cell a leaving guest takes, so the next arrival fits beside them. */
const LEAVING_SHARE = 0.45;

/** A room is held on a night when a live booking covers it; cancelled and no-show bookings leave it free. */
function isRoomBookedOn(room: CalendarRoom, dateStr: string, reservations: CalendarReservation[]): boolean {
  return reservations.some(
    (res) =>
      (res.roomId === room.id || res.roomNumber === room.number) &&
      res.status !== 'Cancelled' &&
      res.status !== 'No-show' &&
      // A guest who left early does not keep the room any more.
      !(res.status === 'Checked-out' && dateStr >= todayIso()) &&
      res.checkInDate <= dateStr &&
      dateStr < (isOverdue(res) ? shownCheckOut(res) : res.checkOutDate)
  );
}

function findHold(holds: RoomHoldRow[], room: CalendarRoom, dateStr: string): RoomHoldRow | undefined {
  return holds.find((hold) => hold.roomNumber === room.number && hold.date === dateStr);
}

/** Free rooms per night: booked, held and blocked rooms are not free, out-of-order rooms are not counted at all. */
function nightlyAvailability(roomList: CalendarRoom[], days: string[], reservations: CalendarReservation[], holds: RoomHoldRow[]) {
  const sellable = roomList.filter((r) => r.bookable && r.status !== 'Out-of-Order');
  return days.map((dateStr) => ({
    dateStr,
    free: sellable.filter((r) => !isRoomBookedOn(r, dateStr, reservations) && !findHold(holds, r, dateStr)).length,
    total: sellable.length,
  }));
}

function AvailabilityPill({ free, total }: { free: number; total: number }) {
  if (free === 0) {
    return <span className="rounded-full bg-danger-bg px-2 py-0.5 text-micro font-bold text-danger-text">All Sold</span>;
  }
  return (
    <span className="tnum rounded-full bg-neutral-bg px-2 py-0.5 text-micro font-bold text-ink" title={`${free} of ${total} rooms free`}>
      {free} AVL
    </span>
  );
}

/** AVL pill with a small tick beside it that opens the distribution status for that category and night. */
function AvailabilityWithStatus({ free, total, label, onOpen }: { free: number; total: number; label: string; onOpen: (anchor: DOMRect) => void }) {
  return (
    <div className="flex items-center gap-1">
      <AvailabilityPill free={free} total={total} />
      <button
        type="button"
        onClick={(e) => onOpen(e.currentTarget.getBoundingClientRect())}
        title="Distribution status"
        aria-label={`Distribution status for ${label}`}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--color-success-text)] text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
      >
        <Lucide.Check size={10} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}

function ResizeHandle({ side, onPointerDown }: { side: 'start' | 'end'; onPointerDown: (e: React.PointerEvent) => void }) {
  return (
    <div
      onPointerDown={onPointerDown}
      title={side === 'start' ? 'Drag to adjust arrival date' : 'Drag to adjust departure date'}
      className={`absolute bottom-0 top-0 z-10 flex w-2.5 cursor-ew-resize items-center justify-center opacity-40 transition-opacity group-hover:opacity-100 ${side === 'start' ? 'left-0' : 'right-0'}`}
    >
      <span className="h-4 w-0.5 rounded-full bg-current/50" />
    </div>
  );
}

function StatusGlyph({ status }: { status: CalendarReservationStatus }) {
  if (status === 'Checked-in') return <Lucide.Key size={12} aria-hidden="true" />;
  if (status === 'Confirmed') return <Lucide.Check size={12} aria-hidden="true" />;
  if (status === 'Tentative' || status === 'Pending') return <Lucide.Clock size={12} aria-hidden="true" />;
  if (status === 'Cancelled' || status === 'No-show') return <Lucide.CircleX size={12} aria-hidden="true" />;
  return null;
}

function ReservationBar({
  res,
  left,
  width,
  startedBefore,
  endsAfter,
  isDragging,
  overdue,
  onPointerDown,
  onOpen,
}: {
  res: CalendarReservation;
  left: number;
  width: number;
  startedBefore: boolean;
  endsAfter: boolean;
  isDragging: boolean;
  /** Should have left already, but is still in the room. */
  overdue: boolean;
  onPointerDown: (e: React.PointerEvent, dragType: DragType) => void;
  onOpen: (anchor: DOMRect) => void;
}) {
  const tone = overdue
    ? { background: 'var(--color-danger-bg)', color: 'var(--color-danger-text)', border: 'var(--color-danger-border)', accent: 'var(--color-danger-text)' }
    : RESERVATION_BAR_TONES[res.status];
  const inactive = res.status === 'Cancelled' || res.status === 'No-show';
  const adjustable = res.status !== 'Cancelled';
  // A guest who is about to leave, or should have, has a short bar: the name matters most there.
  const compact = overdue || width < 80;

  return (
    <div
      role="button"
      tabIndex={0}
      data-reservation={res.recordId}
      onPointerDown={(e) => onPointerDown(e, 'move')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(e.currentTarget.getBoundingClientRect());
        }
      }}
      aria-label={`${res.guestName}, ${overdue ? 'should have left, ' : ''}${res.status}, ${res.checkInDate} to ${res.checkOutDate}. Select to view, edit or cancel.`}
      title={`${overdue ? 'Should have left · ' : ''}${res.guestName} (${res.id}) · ${res.checkInDate} to ${res.checkOutDate} (${res.nights}n) · ₹${res.totalAmount.toLocaleString('en-IN')}`}
      style={{
        left,
        width,
        top: 6,
        bottom: 6,
        background: tone.background,
        color: tone.color,
        borderColor: tone.border,
        borderLeft: `3px solid ${tone.accent}`,
      }}
      className={`group absolute z-10 flex select-none items-center gap-1.5 overflow-hidden border px-2 text-label font-semibold shadow-xs transition-[filter,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${startedBefore ? 'rounded-l-none' : 'rounded-l-lg'} ${endsAfter ? 'rounded-r-none' : 'rounded-r-lg'} ${res.status === 'Cancelled' ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'} ${isDragging ? 'opacity-30' : 'hover:brightness-[0.98]'} ${inactive ? 'opacity-75' : ''}`}
    >
      {!startedBefore && adjustable && (
        <ResizeHandle side="start" onPointerDown={(e) => onPointerDown(e, 'resize-start')} />
      )}
      {startedBefore && !compact && <span className="font-mono text-micro opacity-75" aria-hidden="true">‹</span>}
      <span className={`min-w-0 truncate ${inactive ? 'line-through' : ''}`}>{res.guestName}</span>
      {!compact && (
        <span className="shrink-0 rounded border px-1 text-micro font-semibold" style={{ borderColor: tone.border }}>
          {res.nights}n
        </span>
      )}
      {(!compact || overdue) && (
        <span className="ml-auto shrink-0 pl-1" aria-hidden="true">
          {overdue ? <Lucide.AlarmClock size={12} /> : <StatusGlyph status={res.status} />}
        </span>
      )}
      {endsAfter && <span className="font-mono text-micro opacity-75" aria-hidden="true">›</span>}
      {!endsAfter && adjustable && (
        <ResizeHandle side="end" onPointerDown={(e) => onPointerDown(e, 'resize-end')} />
      )}
    </div>
  );
}

/** What a booking clicked on the calendar offers: the check-in or check-out it is ready for, viewing always, editing while it is live, cancelling until the guest arrives. */
function bookingActionsFor(res: CalendarReservation, can: (permission: string) => boolean): CellAction[] {
  const step = stayStepOf(res.status, can);
  const actions: CellAction[] = step ? [step, 'View'] : ['View'];
  if (['Confirmed', 'Tentative', 'Pending', 'Checked-in'].includes(res.status)) actions.push('Edit');
  if (['Confirmed', 'Tentative', 'Pending'].includes(res.status)) actions.push('Cancel');
  return actions;
}

export function RoomCalendar({
  go,
  onReservationUpdated,
  filters,
}: {
  go?: (t: NavTarget) => void;
  onReservationUpdated?: () => void;
  filters: ReservationFilters;
}) {
  // The window starts on the range's first night, or today when no range is set;
  // the arrows move it by a full window. Changing the range resets the window to its start.
  const today = todayIso();
  const windowAnchor = filters.from || today;
  // A booking just saved is brought into view: first by its dates, then by scrolling once it has loaded
  const [savedBooking] = useState(peekSavedBooking);
  const [startOffset, setStartOffset] = useState(() => {
    if (!savedBooking) return 0;
    const daysAhead = Math.round((Date.parse(savedBooking.checkIn) - Date.parse(windowAnchor)) / 86_400_000);
    return daysAhead >= 0 && daysAhead < DAYS_IN_VIEW ? 0 : daysAhead;
  });
  const [anchorSeen, setAnchorSeen] = useState(windowAnchor);
  if (anchorSeen !== windowAnchor) {
    setAnchorSeen(windowAnchor);
    setStartOffset(0);
  }
  const days = useMemo(
    () => Array.from({ length: DAYS_IN_VIEW }, (_, i) => addDaysToIso(windowAnchor, startOffset + i)),
    [windowAnchor, startOffset]
  );
  const firstDay = days[0];
  // The month or months the visible days fall in, shown between the arrows
  const from = formatCalendarDate(firstDay);
  const to = formatCalendarDate(days[DAYS_IN_VIEW - 1]);
  const monthLabel =
    from.year !== to.year
      ? `${from.monthName} ${from.year} – ${to.monthName} ${to.year}`
      : `${from.month === to.month ? from.monthName : `${from.monthName} – ${to.monthName}`} ${to.year}`;
  const horizonEnd = addDaysToIso(days[DAYS_IN_VIEW - 1], 1);

  // Master data synchronized with the central PMS store
  const [rooms] = useState<CalendarRoom[]>(loadCalendarRooms);
  const [reservations, setReservations] = useState<CalendarReservation[]>([]);
  const [reservationsVersion, setReservationsVersion] = useState(0);
  // Only the stays touching the visible days are loaded, every page of them.
  useEffect(() => {
    let active = true;
    const load = async () => {
      const range = { checkInTo: addDaysToIso(horizonEnd, -1), checkOutFrom: addDaysToIso(firstDay, 1) };
      const rows: ReservationRow[] = [];
      for (let page = 1; ; page += 1) {
        const result = await reservationApi.list('', undefined, page, PAGE_SIZE, range);
        rows.push(...result.data);
        if (!result.hasMore) break;
      }
      // Guests who should have left before the first day shown but are still in their rooms.
      const today = todayIso();
      if (today >= firstDay && today < horizonEnd) {
        const known = new Set(rows.map((row) => row.id));
        for (let page = 1; ; page += 1) {
          const result = await reservationApi.list('', undefined, page, PAGE_SIZE, { checkOutTo: firstDay, status: 'CHECKED_IN' });
          rows.push(...result.data.filter((row) => !known.has(row.id)));
          if (!result.hasMore) break;
        }
      }
      if (active) setReservations(toCalendarReservations(rows, rooms));
    };
    load().catch(() => toast.error('Could not load reservations'));
    return () => {
      active = false;
    };
  }, [rooms, firstDay, horizonEnd, reservationsVersion]);

  useEffect(() => {
    if (!savedBooking) return;
    const bar = gridContainerRef.current?.querySelector(`[data-reservation="${CSS.escape(savedBooking.id)}"]`);
    if (!bar) return;
    // Scrolls the grid and the page: the row can be below either one's visible area
    bar.scrollIntoView({ block: 'center', inline: 'center' });
    forgetSavedBooking();
  }, [savedBooking, reservations]);

  // Held and blocked room-nights for the visible days
  const [holds, setHolds] = useState<RoomHoldRow[]>([]);
  const [holdsVersion, setHoldsVersion] = useState(0);
  useEffect(() => {
    let active = true;
    roomHoldApi
      .list(firstDay, addDaysToIso(horizonEnd, -1))
      .then((rows) => {
        if (active) setHolds(rows);
      })
      .catch(() => toast.error('Could not load held and blocked rooms'));
    return () => {
      active = false;
    };
  }, [firstDay, horizonEnd, holdsVersion]);

  // Public holidays of the property's country for the visible days
  const [holidays, setHolidays] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let active = true;
    holidayApi
      .list(firstDay, addDaysToIso(horizonEnd, -1))
      .then((rows) => {
        if (!active) return;
        const byDate: Record<string, string[]> = {};
        for (const row of rows) (byDate[row.date] ??= []).push(row.name);
        setHolidays(byDate);
      })
      .catch(() => toast.error('Could not load holidays'));
    return () => {
      active = false;
    };
  }, [firstDay, horizonEnd]);

  // Day notes and enquiries: summary drives the header icons, the date opens the day log
  const [dayLog, setDayLog] = useState<Record<string, DayLogSummaryRow>>({});
  const [dayLogVersion, setDayLogVersion] = useState(0);
  const [openLog, setOpenLog] = useState<{ date: string; kind: 'note' | 'enquiries' } | null>(null);
  useEffect(() => {
    let active = true;
    dayLogApi
      .summary(days)
      .then((summary) => {
        if (active) setDayLog(summary);
      })
      .catch(() => toast.error('Could not load day notes'));
    return () => {
      active = false;
    };
  }, [days, dayLogVersion]);

  // Distribution status popover opened from a category's AVL tick
  const [distribution, setDistribution] = useState<{ roomType: string; date: string; free: number; anchor: DOMRect } | null>(null);

  // Change confirmation after a drag
  const [pendingChange, setPendingChange] = useState<ProposedReservationChange | null>(null);
  const [isSavingChange, setIsSavingChange] = useState(false);

  // Drag & resize
  const [dragState, setDragState] = useState<DragState | null>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const isPointerDownRef = useRef(false);

  // Day columns share the card width; they only get narrower than the minimum by scrolling sideways.
  const [dayWidth, setDayWidth] = useState(MIN_DAY_WIDTH);
  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const measure = () =>
      setDayWidth(Math.max(MIN_DAY_WIDTH, Math.floor((el.clientWidth - ROOM_COL_WIDTH) / DAYS_IN_VIEW)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const canvasWidth = DAYS_IN_VIEW * dayWidth;
  const gridWidth = ROOM_COL_WIDTH + canvasWidth;

  // Categories start expanded; collapsing one hides its room rows but keeps its AVL line
  const [collapsedTypes, setCollapsedTypes] = useState<Set<CalendarRoom['type']>>(() => new Set());
  const toggleType = (type: CalendarRoom['type']) =>
    setCollapsedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  // Categories keep the order they first appear in; rooms are sorted by category, then by number
  const typeOrder = useMemo(() => {
    const order = new Map<CalendarRoom['type'], number>();
    rooms.forEach((r) => {
      if (!order.has(r.type)) order.set(r.type, order.size);
    });
    return order;
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const needle = filters.q.trim().toLowerCase();
    return rooms.filter((r) => {
      const matchType = filters.roomType === 'All' || r.type === filters.roomType;
      const matchSearch =
        !needle ||
        r.number.includes(filters.q.trim()) ||
        reservations.some(
          (res) =>
            res.roomId === r.id &&
            (res.guestName.toLowerCase().includes(needle) || res.id.toLowerCase().includes(needle))
        );
      return matchType && matchSearch;
    }).sort((a, b) => (typeOrder.get(a.type) ?? 0) - (typeOrder.get(b.type) ?? 0) || a.number.localeCompare(b.number));
  }, [rooms, typeOrder, filters.roomType, filters.q, reservations]);

  // Rows a drag can land on: the rooms of expanded categories, in the order they are drawn
  const visibleRooms = useMemo(
    () => filteredRooms.filter((r) => !collapsedTypes.has(r.type)),
    [filteredRooms, collapsedTypes]
  );

  const availability = useMemo(() => nightlyAvailability(rooms, days, reservations, holds), [days, rooms, reservations, holds]);

  // Each category's AVL counts all of its rooms, like the Total line counts all rooms
  const categoryAvailability = useMemo(
    () =>
      new Map(
        [...typeOrder.keys()].map((type) => [
          type,
          nightlyAvailability(rooms.filter((r) => r.type === type), days, reservations, holds),
        ])
      ),
    [days, rooms, reservations, holds, typeOrder]
  );

  // Cell the user clicked, waiting for an action
  const [cellAction, setCellAction] = useState<{ room: CalendarRoom; date: string; anchor: DOMRect; step: 'menu' | CellHoldKind } | null>(null);

  /**
   * Clicking a free day cell offers Book, Hold or Block; a held or blocked cell offers Release or Unblock.
   * Book opens a new reservation pre-filled with that room and night (check-out defaults to the next day).
   */
  const handleNewReservation = (room: CalendarRoom, checkIn: string, anchor: DOMRect) => {
    const covered = reservations.some(
      (res) =>
        (res.roomId === room.id || res.roomNumber === room.number) &&
        res.status !== 'Cancelled' &&
        res.status !== 'No-show' &&
        res.checkInDate <= checkIn &&
        checkIn < res.checkOutDate
    );
    if (covered) return;

    // A held or blocked night can always be freed, even if the room has since gone out of order
    if (findHold(holds, room, checkIn)) {
      setCellAction({ room, date: checkIn, anchor, step: 'menu' });
      return;
    }

    if (!room.bookable) {
      toast.info('Room not bookable', {
        detail:
          room.type === UNASSIGNED_TYPE_NAME
            ? `Room ${room.number} is not linked to a room yet. Link it in Room Settings > Floor Management.`
            : `Room ${room.number} (${room.type}) cannot be booked: its room type is not active.`,
      });
      return;
    }

    if (room.status === 'Out-of-Order') {
      toast.info('Room unavailable', { detail: `Room ${room.number} is out of order and cannot be booked.` });
      return;
    }

    setCellAction({ room, date: checkIn, anchor, step: 'menu' });
  };

  const startBooking = (room: CalendarRoom, checkIn: string) => {
    setCellAction(null);
    if (!go) {
      toast.info('New reservation', { detail: 'Open Reservations to create this booking.' });
      return;
    }

    const checkOut = addDaysToIso(checkIn, 1);
    go({
      view: 'new-reservation',
      draft: { roomId: room.id, roomNumber: room.number, roomType: room.type, checkIn, checkOut },
    });
    toast.success('New reservation started', { detail: `Room ${room.number} · ${checkIn} → ${checkOut}` });
  };

  // The calendar reloads after every change, refused ones too, so it shows what the data layer holds.
  const saveHold = async (change: () => Promise<unknown>, done: string, failed: string, detail: string) => {
    setCellAction(null);
    try {
      await change();
      toast.success(done, { detail });
    } catch (error) {
      toast.error(failed, { detail: error instanceof Error ? error.message : 'The change was refused.' });
    } finally {
      setHoldsVersion((v) => v + 1);
    }
  };

  const markCell = (room: CalendarRoom, date: string, kind: CellHoldKind, note: string) =>
    saveHold(
      () => roomHoldApi.create({ roomNumber: room.number, date, kind: kind === 'Hold' ? 'HOLD' : 'BLOCK', note }),
      kind === 'Hold' ? 'Room held' : 'Room blocked',
      kind === 'Hold' ? 'Room not held' : 'Room not blocked',
      `Room ${room.number} · ${date}`
    );

  const clearMark = (room: CalendarRoom, date: string, action: 'Release' | 'Unblock') =>
    saveHold(
      () => roomHoldApi.remove(room.number, date),
      action === 'Release' ? 'Room released' : 'Room unblocked',
      action === 'Release' ? 'Room not released' : 'Room not unblocked',
      `Room ${room.number} · ${date}`
    );

  const menuMark = cellAction && findHold(holds, cellAction.room, cellAction.date);

  // Clicking a booking offers Edit and Cancel, for the statuses that allow them
  const [bookingAction, setBookingAction] = useState<{ res: CalendarReservation; anchor: DOMRect; step: 'menu' | 'cancel' | StayStep } | null>(null);
  const { can } = useAuth();
  const openReservation = useCallback((res: CalendarReservation, anchor: DOMRect) => {
    setBookingAction({ res, anchor, step: 'menu' });
  }, []);

  const viewReservation = (res: CalendarReservation) => {
    setBookingAction(null);
    const focusId = res.recordId ?? res.id;
    if (go) go(isServerProperty(requireActivePropertyId()) ? { view: 'booking', focusId } : { view: 'new-reservation', focusId, mode: 'view' });
    else toast.info('View reservation', { detail: 'Open Reservations to view this booking.' });
  };

  const editReservation = (res: CalendarReservation) => {
    setBookingAction(null);
    if (go) go({ view: 'new-reservation', focusId: res.recordId ?? res.id });
    else toast.info('Edit reservation', { detail: 'Open Reservations to edit this booking.' });
  };

  // ================= DRAG & DROP =================

  const handlePointerDown = (e: React.PointerEvent, res: CalendarReservation, dragType: DragType) => {
    if (e.button !== 0) return; // primary button or touch only
    // A cancelled booking cannot be dragged, but it can still be opened to view.
    if (res.status === 'Cancelled') {
      openReservation(res, new DOMRect(e.clientX, e.clientY, 0, 0));
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    isPointerDownRef.current = true;

    setDragState({
      isDragging: false,
      reservationId: res.id,
      dragType,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      originRoomId: res.roomId,
      originCheckIn: res.checkInDate,
      originCheckOut: res.checkOutDate,
      proposedRoomId: res.roomId,
      proposedCheckIn: res.checkInDate,
      proposedCheckOut: res.checkOutDate,
      isValid: true,
    });
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDownRef.current || !dragState) return;

      const deltaX = e.clientX - dragState.startX;
      const deltaY = e.clientY - dragState.startY;
      if (Math.abs(deltaX) <= 4 && Math.abs(deltaY) <= 4) return;

      const res = reservations.find((r) => r.id === dragState.reservationId);
      if (!res) return;

      const daysShift = Math.round(deltaX / dayWidth);
      let proposedCheckIn = dragState.originCheckIn;
      let proposedCheckOut = dragState.originCheckOut;

      if (dragState.dragType === 'move') {
        proposedCheckIn = addDaysToIso(dragState.originCheckIn, daysShift);
        proposedCheckOut = addDaysToIso(dragState.originCheckOut, daysShift);
      } else if (dragState.dragType === 'resize-start') {
        proposedCheckIn = addDaysToIso(dragState.originCheckIn, daysShift);
        if (proposedCheckIn >= dragState.originCheckOut) {
          proposedCheckIn = addDaysToIso(dragState.originCheckOut, -1);
        }
      } else if (dragState.dragType === 'resize-end') {
        proposedCheckOut = addDaysToIso(dragState.originCheckOut, daysShift);
        if (proposedCheckOut <= dragState.originCheckIn) {
          proposedCheckOut = addDaysToIso(dragState.originCheckIn, 1);
        }
      }

      // Vertical movement changes the room, for moves only
      let proposedRoomId = dragState.originRoomId;
      if (dragState.dragType === 'move') {
        const rowsShift = Math.round(deltaY / ROW_HEIGHT);
        const currentIdx = visibleRooms.findIndex((r) => r.id === dragState.originRoomId);
        if (currentIdx !== -1) {
          const targetIdx = Math.max(0, Math.min(visibleRooms.length - 1, currentIdx + rowsShift));
          proposedRoomId = visibleRooms[targetIdx].id;
        }
      }

      const targetRoom = rooms.find((r) => r.id === proposedRoomId) || rooms[0];
      const valResult = validateReservationMove({
        reservation: res,
        targetRoom,
        proposedCheckIn,
        proposedCheckOut,
        allReservations: reservations,
        holds,
      });

      setDragState((prev) =>
        prev
          ? {
            ...prev,
            isDragging: true,
            currentX: e.clientX,
            currentY: e.clientY,
            proposedRoomId,
            proposedCheckIn,
            proposedCheckOut,
            isValid: valResult.isValid,
            invalidReason: valResult.reason,
          }
          : null
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isPointerDownRef.current || !dragState) return;
      isPointerDownRef.current = false;

      const res = reservations.find((r) => r.id === dragState.reservationId);

      // A click without a real drag offers Edit and Cancel next to where it was clicked
      if (!dragState.isDragging && res) {
        setDragState(null);
        openReservation(res, new DOMRect(e.clientX, e.clientY, 0, 0));
        return;
      }

      if (dragState.isDragging && res) {
        const hasDatesChanged =
          dragState.proposedCheckIn !== dragState.originCheckIn ||
          dragState.proposedCheckOut !== dragState.originCheckOut;
        const hasRoomChanged = dragState.proposedRoomId !== dragState.originRoomId;

        if (!hasDatesChanged && !hasRoomChanged) {
          setDragState(null);
          return;
        }

        const originalRoom = rooms.find((r) => r.id === dragState.originRoomId) || rooms[0];
        const proposedRoom = rooms.find((r) => r.id === dragState.proposedRoomId) || rooms[0];

        const valResult = validateReservationMove({
          reservation: res,
          targetRoom: proposedRoom,
          proposedCheckIn: dragState.proposedCheckIn,
          proposedCheckOut: dragState.proposedCheckOut,
          allReservations: reservations,
          holds,
        });

        if (!valResult.isValid) {
          toast.error('Cannot Reallocate', { detail: valResult.reason });
          setDragState(null);
          return;
        }

        const change: ProposedReservationChange = {
          reservation: res,
          originalRoom,
          proposedRoom,
          originalCheckIn: dragState.originCheckIn,
          proposedCheckIn: dragState.proposedCheckIn,
          originalCheckOut: dragState.originCheckOut,
          proposedCheckOut: dragState.proposedCheckOut,
          originalNights: res.nights,
          proposedNights: countNights(dragState.proposedCheckIn, dragState.proposedCheckOut),
          originalTotal: res.totalAmount,
          proposedTotal: valResult.proposedTotal,
          priceDifference: valResult.priceDifference,
          type:
            hasRoomChanged && hasDatesChanged
              ? 'combined'
              : hasRoomChanged
                ? 'move-room'
                : dragState.dragType === 'resize-start'
                  ? 'resize-start'
                  : dragState.dragType === 'resize-end'
                    ? 'resize-end'
                    : 'move-date',
        };

        setPendingChange(change);
      }

      setDragState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [dragState, reservations, holds, visibleRooms, rooms, dayWidth, openReservation]);

  /** A move only a manager may make, waiting for the reason. */
  const [askReason, setAskReason] = useState<{ problem: string; save: (reason?: string) => Promise<void>; savedSome: () => boolean } | null>(null);

  // Save the confirmed change, then reload so the calendar shows what the data layer holds
  const handleConfirmChange = async () => {
    if (!pendingChange) return;
    const { reservation, originalRoom, proposedRoom, originalCheckIn, originalCheckOut, proposedCheckIn, proposedCheckOut } =
      pendingChange;
    const recordId = reservation.recordId ?? reservation.id;
    const roomChanged = originalRoom.id !== proposedRoom.id;
    const datesChanged = originalCheckIn !== proposedCheckIn || originalCheckOut !== proposedCheckOut;
    const { roomLineId } = reservation;
    if (roomChanged && !roomLineId) {
      toast.error('Cannot Reallocate', { detail: 'This booking has no room line to move.' });
      setPendingChange(null);
      return;
    }

    let version = reservation.version;
    const saveDates = async (overrideReason?: string) => {
      const saved = await reservationApi.update(recordId, {
        checkInDate: proposedCheckIn,
        checkOutDate: proposedCheckOut,
        version,
        ...(overrideReason ? { overrideReason } : {}),
      });
      version = saved.version;
    };
    const saveRoom = async (overrideReason?: string) => {
      const saved = await reservationApi.assignRoom(recordId, proposedRoom.number, roomLineId!, version, overrideReason);
      version = saved.version;
    };
    const steps = [...(datesChanged ? [saveDates] : []), ...(roomChanged ? [saveRoom] : [])];
    // Dates and room are two saves. When the current room is taken on the new dates, move room first.
    const currentRoomTaken = reservations.some(
      (other) =>
        other.recordId !== recordId &&
        other.roomId === originalRoom.id &&
        other.status !== 'No-show' &&
        other.checkInDate < proposedCheckOut &&
        proposedCheckIn < other.checkOutDate
    );
    if (currentRoomTaken) steps.reverse();

    let saved = 0;
    const save = async (overrideReason?: string) => {
      setIsSavingChange(true);
      try {
        // A second try, with the reason, goes on from the save that was refused.
        while (saved < steps.length) {
          await steps[saved]!(overrideReason);
          saved += 1;
        }
        toast.success('Reservation updated', {
          detail: `${reservation.guestName}: Room ${proposedRoom.number} (${proposedCheckIn} → ${proposedCheckOut}).`,
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'The change was refused.';
        if (!overrideReason && needsReason(reason)) {
          setAskReason({ problem: withoutHint(reason), save, savedSome: () => saved > 0 });
          return;
        }
        toast.error(saved ? 'Only part of the change was saved' : 'Change not saved', { detail: reason });
      } finally {
        setIsSavingChange(false);
        setPendingChange(null);
        setReservationsVersion((v) => v + 1);
        if (saved) onReservationUpdated?.();
      }
    };
    await save();
  };

  const ghost = dragState?.isDragging
    ? barGeometry(dragState.proposedCheckIn, dragState.proposedCheckOut, firstDay, horizonEnd, dayWidth)
    : null;

  return (
    <div className="flex w-full flex-col gap-4 font-sans text-ink select-none">
      <section className="pms-card overflow-hidden" aria-label="Room reservation timeline">
        {/* Toolbar: the visible month, with the window navigation arrows at the left and right extremes */}
        <div className="flex items-center justify-between border-b border-divider px-3 py-2 sm:px-4">
          <IconButton
            variant="ghost"
            type="button"
            onClick={() => setStartOffset((o) => o - DAYS_IN_VIEW)}
            title={`Previous ${DAYS_IN_VIEW} days`}
            aria-label={`Previous ${DAYS_IN_VIEW} days`}
          >
            <Lucide.ChevronLeft size={16} />
          </IconButton>
          <h2 className="text-center text-title font-semibold text-ink" aria-live="polite">
            {monthLabel}
          </h2>
          <IconButton
            variant="ghost"
            type="button"
            onClick={() => setStartOffset((o) => o + DAYS_IN_VIEW)}
            title={`Next ${DAYS_IN_VIEW} days`}
            aria-label={`Next ${DAYS_IN_VIEW} days`}
          >
            <Lucide.ChevronRight size={16} />
          </IconButton>
        </div>

        {/* The only scroller. Vertical scrolling stays inside the card; the header sticks to its top. */}
        <div ref={gridContainerRef} className="relative max-h-[72vh] overflow-auto">
          <div className="relative min-w-max" style={{ width: `${gridWidth}px` }}>
            {/* Dates and the per-day availability row share one sticky block, so they stay visible while scrolling */}
            <div className="sticky top-0 z-30 bg-surface">
              <div className="flex border-b border-border bg-surface" style={{ height: `${AVAIL_ROW_HEIGHT}px` }}>
                <div
                  className="sticky left-0 z-40 flex shrink-0 items-center border-r border-border bg-page px-3 text-micro font-bold uppercase tracking-wider text-ink-secondary"
                  style={{ width: `${ROOM_COL_WIDTH}px` }}
                >
                  <span className="truncate">Holidays</span>
                </div>
                {days.map((dateStr) => {
                  const events = holidays[dateStr] ?? [];
                  const label = events.join(', ');
                  return (
                    <div
                      key={dateStr}
                      className="flex min-w-0 shrink-0 items-center justify-center border-r border-border px-1"
                      style={{ width: `${dayWidth}px` }}
                    >
                      {events.length > 0 && (
                        <span
                          className="max-w-full truncate rounded-full bg-warning-bg px-2 py-0.5 text-micro font-semibold text-warning-text"
                          title={label}
                        >
                          {label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex border-b border-border bg-surface">
                <div
                  className="sticky left-0 z-40 flex shrink-0 items-end border-r border-border bg-page px-3 pb-2 text-micro font-bold uppercase tracking-wider text-ink-secondary"
                  style={{ width: `${ROOM_COL_WIDTH}px` }}
                >
                  Room
                </div>
                {days.map((dateStr) => {
                  const isToday = dateStr === today;
                  const info = formatCalendarDate(dateStr);
                  const isWeekend = info.isWeekend;
                  const log = dayLog[dateStr];
                  const enquiryCount = log?.enquiryCount ?? 0;
                  return (
                    <div
                      key={dateStr}
                      className="flex shrink-0 flex-col items-center gap-1.5 border-r border-border px-1 py-2.5"
                      style={{
                        width: `${dayWidth}px`,
                        background: isToday
                          ? 'color-mix(in srgb, var(--color-primary) 9%, var(--color-surface))'
                          : isWeekend
                            ? 'color-mix(in srgb, var(--color-muted-surface) 60%, var(--color-surface))'
                            : 'var(--color-surface)',
                        boxShadow: isToday ? 'inset 0 -2px 0 var(--color-primary)' : undefined,
                      }}
                    >
                      <span
                        className={`text-micro font-semibold uppercase leading-none tracking-wider ${isToday ? 'text-[var(--color-primary)]' : 'text-ink-secondary'}`}
                      >
                        {info.weekday}
                      </span>
                      <div className="flex w-full items-center justify-between">
                        <DayLogButton
                          icon={<Lucide.StickyNote size={11} aria-hidden="true" />}
                          label={`${log?.hasNote ? 'Note written' : 'No note'} for ${dateStr}`}
                          filled={Boolean(log?.hasNote)}
                          tone="warning"
                          onClick={() => setOpenLog({ date: dateStr, kind: 'note' })}
                        />
                        <span
                          className={`tnum flex h-7 w-7 items-center justify-center rounded-full text-body font-bold leading-none ${isToday ? 'bg-[var(--color-primary)] text-white' : 'text-ink'}`}
                        >
                          {info.dayNum}
                        </span>
                        <DayLogButton
                          icon={<Lucide.MessageSquareText size={11} aria-hidden="true" />}
                          label={`${enquiryCount} enquir${enquiryCount === 1 ? 'y' : 'ies'} for ${dateStr}`}
                          filled={enquiryCount > 0}
                          tone="info"
                          onClick={() => setOpenLog({ date: dateStr, kind: 'enquiries' })}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex border-b border-border bg-surface" style={{ height: `${AVAIL_ROW_HEIGHT}px` }}>
                <div
                  className="sticky left-0 z-40 flex shrink-0 items-center border-r border-border bg-page px-3 text-micro font-bold uppercase tracking-wider text-ink-secondary"
                  style={{ width: `${ROOM_COL_WIDTH}px` }}
                >
                  Total
                </div>
                {availability.map(({ dateStr, free, total }) => (
                  <div
                    key={dateStr}
                    className="flex shrink-0 items-center justify-center border-r border-border"
                    style={{ width: `${dayWidth}px` }}
                  >
                    <AvailabilityPill free={free} total={total} />
                  </div>
                ))}
              </div>
            </div>

            {/* Rooms */}
            {filteredRooms.length === 0 ? (
              <div className="flex min-h-52 flex-col items-center justify-center gap-2 px-6 text-center" role="status">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-muted-surface)] text-[var(--color-ink-secondary)]">
                  <Lucide.SearchX size={18} />
                </span>
                <span className="text-body font-semibold text-ink">No rooms match these filters</span>
                <span className="text-label text-ink-secondary">Try a different room type, floor, or search.</span>
              </div>
            ) : (
              filteredRooms.map((room, index) => {
                const startsCategory = index === 0 || filteredRooms[index - 1].type !== room.type;
                const isCollapsed = collapsedTypes.has(room.type);
                // Collapsed category: only its header line is drawn
                if (isCollapsed && !startsCategory) return null;
                const isOOO = room.status === 'Out-of-Order' || !room.bookable;
                const isTargetRow = dragState?.isDragging && dragState?.proposedRoomId === room.id;
                const roomReservations = reservations.filter(
                  (res) =>
                    (res.roomId === room.id || res.roomNumber === room.number) &&
                    matchesStatusFilter(res.status, filters.status) &&
                    (filters.source === 'All' || res.bookingSource === filters.source) &&
                    stayOverlapsRange(res.checkInDate, res.checkOutDate, filters.from, filters.to)
                );

                return (
                  <Fragment key={room.id}>
                  {startsCategory && (
                    <div className="flex border-b border-border bg-surface" style={{ height: `${AVAIL_ROW_HEIGHT}px` }}>
                      <div
                        className="sticky left-0 z-20 shrink-0 border-r border-border bg-page"
                        style={{ width: `${ROOM_COL_WIDTH}px` }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleType(room.type)}
                          aria-expanded={!isCollapsed}
                          title={`${isCollapsed ? 'Expand' : 'Collapse'} ${room.type} rooms`}
                          className="flex h-full w-full items-center gap-1 px-2 text-left text-micro font-bold uppercase tracking-wider text-ink hover:bg-page/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                        >
                          {isCollapsed ? <Lucide.ChevronRight size={12} aria-hidden="true" /> : <Lucide.ChevronDown size={12} aria-hidden="true" />}
                          <span className="min-w-0 truncate">{room.type}</span>
                        </button>
                      </div>
                      {(categoryAvailability.get(room.type) ?? []).map(({ dateStr, free, total }) => (
                        <div
                          key={dateStr}
                          className="flex shrink-0 items-center justify-center border-r border-border"
                          style={{ width: `${dayWidth}px` }}
                        >
                          <AvailabilityWithStatus
                            free={free}
                            total={total}
                            label={`${room.type} on ${dateStr}`}
                            onOpen={(anchor) => setDistribution({ roomType: room.type, date: dateStr, free, anchor })}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  {!isCollapsed && (
                  <div
                    className={`relative flex border-b border-border/80 transition-colors ${isTargetRow
                      ? dragState?.isValid
                        ? 'bg-[var(--color-muted-surface)] ring-1 ring-inset ring-[var(--color-primary)]/40'
                        : 'bg-[var(--color-danger-bg)] ring-1 ring-inset ring-[var(--color-danger-border)]'
                      : isOOO
                        ? 'bg-page/50'
                        : 'hover:bg-page/60'
                      }`}
                    style={{ height: `${ROW_HEIGHT}px` }}
                  >
                    <div
                      className="sticky left-0 z-20 flex shrink-0 items-center border-r border-border px-3 shadow-xs"
                      style={{
                        width: `${ROOM_COL_WIDTH}px`,
                        background: isTargetRow
                          ? 'color-mix(in srgb, var(--color-primary) 8%, var(--color-surface))'
                          : isOOO
                            ? 'var(--color-muted-surface)'
                            : 'var(--color-surface)',
                      }}
                    >
                      <span className="text-label font-black tracking-tight text-ink">Room {room.number}</span>
                      {!room.bookable && (
                        <span className="ml-2 text-micro font-semibold text-ink-muted">
                          {room.type === UNASSIGNED_TYPE_NAME ? 'Not linked' : 'Not bookable'}
                        </span>
                      )}
                    </div>

                    <div className="relative flex h-full" style={{ width: `${canvasWidth}px` }}>
                      {/* Day cells: click a free one to start a booking */}
                      {days.map((dateStr) => {
                        const isToday = dateStr === today;
                        const info = formatCalendarDate(dateStr);
                        const isBooked = isRoomBookedOn(room, dateStr, reservations);
                        const mark = findHold(holds, room, dateStr);
                        const canCreate = !isBooked && !isOOO && !mark;
                        const markAction = mark && !isBooked ? (mark.kind === 'HOLD' ? 'Release' : 'Unblock') : null;
                        const clickable = canCreate || markAction !== null;
                        const markLabel = mark?.kind === 'HOLD' ? 'Hold' : 'Block';
                        return (
                          <div
                            key={dateStr}
                            role={clickable ? 'button' : undefined}
                            tabIndex={clickable ? 0 : undefined}
                            aria-label={
                              canCreate
                                ? `New reservation for room ${room.number} on ${dateStr}`
                                : markAction
                                  ? `${markAction} room ${room.number} on ${dateStr}`
                                  : undefined
                            }
                            title={
                              canCreate
                                ? `Book, hold or block · Room ${room.number} · ${dateStr}`
                                : mark
                                  ? `${markLabel}${mark.note ? `: ${mark.note}` : ''}${markAction ? ` · select to ${markAction.toLowerCase()}` : ''}`
                                  : undefined
                            }
                            onClick={(e) => handleNewReservation(room, dateStr, e.currentTarget.getBoundingClientRect())}
                            onKeyDown={(e) => {
                              if ((e.key === 'Enter' || e.key === ' ') && clickable) {
                                e.preventDefault();
                                handleNewReservation(room, dateStr, e.currentTarget.getBoundingClientRect());
                              }
                            }}
                            className={`group relative flex h-full shrink-0 items-center justify-center border-r border-border ${clickable ? 'cursor-pointer' : ''}`}
                            style={{
                              width: `${dayWidth}px`,
                              background: isOOO
                                ? 'repeating-linear-gradient(45deg, var(--color-muted-surface), var(--color-muted-surface) 8px, var(--color-surface) 8px, var(--color-surface) 16px)'
                                : isToday
                                  ? 'color-mix(in srgb, var(--color-primary) 5%, var(--color-surface))'
                                  : info.isWeekend
                                    ? 'color-mix(in srgb, var(--color-muted-surface) 45%, var(--color-surface))'
                                    : 'var(--color-surface)',
                            }}
                          >
                            {mark && (
                              <span
                                className={`pointer-events-none max-w-full truncate rounded-md px-1.5 py-0.5 text-micro font-bold ${mark.kind === 'HOLD' ? 'bg-warning-bg text-warning-text' : 'bg-danger-bg text-danger-text'}`}
                              >
                                {markLabel}
                              </span>
                            )}
                            {canCreate && (
                              <span className="pointer-events-none flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5 text-[var(--color-primary)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                <Lucide.Plus size={12} />
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {roomReservations.map((res) => {
                        const checkOut = shownCheckOut(res);
                        const geometry = barGeometry(res.checkInDate, checkOut, firstDay, horizonEnd, dayWidth);
                        if (!geometry) return null;
                        const stillHere = checkOut !== res.checkOutDate;
                        const arrival = roomReservations.some((other) => other !== res && other.checkInDate === today && ['Confirmed', 'Pending', 'Tentative'].includes(other.status));
                        const leaving = res.checkInDate === today && res.status !== 'Checked-in' && res.status !== 'Cancelled' && res.status !== 'No-show'
                          && roomReservations.some((other) => other !== res && shownCheckOut(other) !== other.checkOutDate);
                        const shift = leaving ? dayWidth * LEAVING_SHARE : 0;
                        const trim = stillHere && (!isOverdue(res) || arrival) ? dayWidth * (1 - LEAVING_SHARE) : 0;
                        return (
                          <ReservationBar
                            key={res.id}
                            res={res}
                            left={geometry.left + shift}
                            width={Math.max(32, geometry.width - shift - trim)}
                            overdue={isOverdue(res)}
                            startedBefore={geometry.startedBefore}
                            endsAfter={geometry.endsAfter}
                            isDragging={Boolean(dragState?.isDragging && dragState?.reservationId === res.id)}
                            onPointerDown={(e, dragType) => handlePointerDown(e, res, dragType)}
                            onOpen={(anchor) => openReservation(res, anchor)}
                          />
                        );
                      })}

                      {/* Ghost preview while a booking is being moved or resized */}
                      {isTargetRow && dragState && ghost && (
                        <div
                          className={`pointer-events-none absolute z-20 flex items-center justify-between rounded-xl border-2 border-dashed px-2.5 py-0.5 text-label font-bold shadow-xl ${dragState.isValid
                            ? 'border-surface bg-[var(--color-primary)]/90 text-white ring-2 ring-[var(--color-primary)]'
                            : 'border-surface bg-danger-text/90 text-white ring-2 ring-danger-text'
                            }`}
                          style={{ left: ghost.left, width: ghost.width, top: 6, bottom: 6 }}
                        >
                          <span className="truncate">
                            {dragState.isValid ? 'Move:' : 'Conflict:'} {dragState.proposedCheckIn} → {dragState.proposedCheckOut}
                          </span>
                          <span className="shrink-0 text-micro">
                            {dragState.isValid ? 'Drop to confirm' : (dragState.invalidReason ?? '').slice(0, 24)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                  </Fragment>
                );
              })
            )}
          </div>
        </div>
      </section>

      {openLog?.kind === 'note' && (
        <DayNoteModal
          key={`note-${openLog.date}`}
          date={openLog.date}
          onClose={() => setOpenLog(null)}
          onChanged={() => setDayLogVersion((v) => v + 1)}
        />
      )}
      {openLog?.kind === 'enquiries' && (
        <DayEnquiriesModal
          key={`enquiries-${openLog.date}`}
          date={openLog.date}
          onClose={() => setOpenLog(null)}
          onChanged={() => setDayLogVersion((v) => v + 1)}
        />
      )}

      {distribution && (
        <DistributionStatusPopover
          anchor={distribution.anchor}
          roomType={distribution.roomType}
          date={distribution.date}
          free={distribution.free}
          onClose={() => setDistribution(null)}
          onManageOta={() => {
            setDistribution(null);
            if (go) go({ view: 'channel-manager' });
            else toast.info('Manage OTA', { detail: 'Open Channel Manager to manage OTA mappings.' });
          }}
        />
      )}

      {cellAction?.step === 'menu' && (
        <CellActionMenu
          anchor={cellAction.anchor}
          actions={menuMark ? [menuMark.kind === 'HOLD' ? 'Release' : 'Unblock'] : ['Book', 'Hold', 'Block']}
          onClose={() => setCellAction(null)}
          onSelect={(action: CellAction) => {
            if (action === 'Book') startBooking(cellAction.room, cellAction.date);
            else if (action === 'Release' || action === 'Unblock') clearMark(cellAction.room, cellAction.date, action);
            else if (action === 'Hold' || action === 'Block') setCellAction({ ...cellAction, step: action });
          }}
        />
      )}
      {cellAction && cellAction.step !== 'menu' && (
        <CellNoteModal
          key={`${cellAction.room.id}-${cellAction.date}-${cellAction.step}`}
          kind={cellAction.step}
          room={cellAction.room.number}
          date={cellAction.date}
          onConfirm={(note) => markCell(cellAction.room, cellAction.date, cellAction.step as CellHoldKind, note)}
          onClose={() => setCellAction(null)}
        />
      )}

      {bookingAction?.step === 'menu' && (
        <CellActionMenu
          label={`Booking actions for ${bookingAction.res.guestName}`}
          anchor={bookingAction.anchor}
          actions={bookingActionsFor(bookingAction.res, can)}
          onClose={() => setBookingAction(null)}
          onSelect={(action: CellAction) => {
            if (action === 'View') viewReservation(bookingAction.res);
            else if (action === 'Edit') editReservation(bookingAction.res);
            else if (action === 'Cancel') setBookingAction({ ...bookingAction, step: 'cancel' });
            else if (action === 'Check in' || action === 'Check out') setBookingAction({ ...bookingAction, step: action });
          }}
        />
      )}
      {(bookingAction?.step === 'Check in' || bookingAction?.step === 'Check out') && (
        <StayStepDialog
          step={bookingAction.step}
          booking={{
            recordId: bookingAction.res.recordId ?? bookingAction.res.id,
            code: bookingAction.res.bookingCode,
            guest: bookingAction.res.guestName,
            status: bookingAction.res.status,
            currencyCode: bookingAction.res.currencyCode,
          }}
          onDone={() => {
            onReservationUpdated?.();
            setReservationsVersion((v) => v + 1);
          }}
          onClose={() => setBookingAction(null)}
        />
      )}
      {bookingAction?.step === 'cancel' && (
        <CloseBookingDialog
          kind="cancel"
          booking={{
            recordId: bookingAction.res.recordId ?? bookingAction.res.id,
            code: bookingAction.res.bookingCode,
            guest: `${bookingAction.res.guestName} · Room ${bookingAction.res.roomNumber}`,
            currencyCode: bookingAction.res.currencyCode,
          }}
          onDone={() => {
            onReservationUpdated?.();
            setReservationsVersion((v) => v + 1);
          }}
          onClose={() => setBookingAction(null)}
        />
      )}

      <ReservationChangeDialog
        change={pendingChange}
        onConfirm={handleConfirmChange}
        onCancel={() => setPendingChange(null)}
        isSaving={isSavingChange}
      />
      {askReason ? (
        <AllowWithReasonDialog
          problem={askReason.problem}
          onClose={() => {
            if (askReason.savedSome()) toast.info('Only part of the change was saved');
            setAskReason(null);
          }}
          onAllow={(reason) => {
            setAskReason(null);
            void askReason.save(reason);
          }}
        />
      ) : null}
    </div>
  );
}
