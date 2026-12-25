import { useCallback, useMemo, useState, type ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import type { NavTarget } from '../../../shared/config/navigation';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { reservationFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { Avatar, Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { FilterChips, OpsEmpty } from '../../../shared/components/ui/ops';
import { Button } from '../../../shared/components/ui/primitives';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { todayIso } from '../../../shared/utils/date';
import { longDate } from './dashboardText';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

/*
 * Everything on this page is read from the data layer for the active property: reservations (arrivals,
 * departures, in-house, recent) and the room inventory. Nothing is sample data; a property with no
 * bookings shows empty states.
 */

type Stay = ReturnType<typeof reservationFromApi>;

interface DashboardData {
  today: string;
  arrivals: ReservationRow[];
  departures: ReservationRow[];
  inHouse: ReservationRow[];
  recent: ReservationRow[];
}

/** Rows fetched per list; the dashboard shows at most five of each. */
const LIST_SIZE = 50;
const VISIBLE_ROWS = 5;

type TimelineKind = 'arrival' | 'departure' | 'in-house';
type TimelineTab = 'all' | 'arrivals' | 'departures' | 'in-house';

interface TimelineItem {
  id: string;
  kind: TimelineKind;
  stay: Stay;
  time: string | null;
}

const KIND_STYLE: Record<TimelineKind, { tone: 'success' | 'warning' | 'info'; status: string }> = {
  arrival: { tone: 'success', status: 'Arriving' },
  departure: { tone: 'warning', status: 'Due out' },
  'in-house': { tone: 'info', status: 'In house' },
};

function money(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}

const balanceOf = (stay: Stay) => Math.max(0, stay.total - stay.paid);

function statusTone(status: string): 'success' | 'warning' | 'info' | 'neutral' {
  if (status === 'Confirmed') return 'success';
  if (status === 'Pending') return 'warning';
  if (status === 'Checked-in') return 'info';
  return 'neutral';
}

function GuestCell({ stay }: { stay: Stay }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar name={stay.guest} size={24} />
      <div className="pms-pair">
        <span className="truncate text-body font-medium text-ink">{stay.guest}</span>
        <span className="truncate text-label text-ink-secondary">{stay.bookingCode}</span>
      </div>
    </div>
  );
}

function RoomCell({ stay }: { stay: Stay }) {
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      {stay.roomNumber ? <RoomTag>{stay.roomNumber}</RoomTag> : <Badge tone="warning">No room yet</Badge>}
      <span className="text-label text-ink-secondary">{stay.roomType}</span>
    </div>
  );
}

function BalanceBadge({ stay }: { stay: Stay }) {
  const due = balanceOf(stay);
  return due > 0 ? (
    <Badge tone="warning">Due {money(due, stay.currencyCode)}</Badge>
  ) : (
    <Badge tone="success">Paid</Badge>
  );
}

/** Says how many rows a shortened list leaves out; nothing when all of them are on screen. */
function MoreNote({ shown, total, noun }: { shown: number; total: number; noun: string }) {
  if (total <= shown) return null;
  return <p className="mt-2 text-label text-ink-secondary">Showing {shown} of {total} {noun}</p>;
}

/** The guests one desk job is waiting for: who, which room, what they owe. */
function StayList({ title, subtitle, stays, overdueBefore, onOpen, onAll, empty }: {
  title: string;
  subtitle: string;
  stays: Stay[];
  /** Stays that should have ended before this date are marked late. */
  overdueBefore?: string;
  onOpen: (stay: Stay) => void;
  onAll: () => void;
  empty: ReactNode;
}) {
  return (
    <Card>
      <CardTitle
        title={title}
        badge={<span className="tnum text-body text-ink-secondary">{stays.length}</span>}
        subtitle={subtitle}
        action={<Button variant="secondary" type="button" onClick={onAll}>Reservations</Button>}
      />
      {stays.length === 0 ? empty : (
        <ul className="pms-rows">
          {stays.slice(0, VISIBLE_ROWS).map((stay) => (
            <li key={stay.recordId} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="min-w-0 flex-1 basis-52">
                <GuestCell stay={stay} />
                <p className="pl-8 text-label text-ink-secondary">
                  {stay.checkIn} – {stay.checkOut}, {stay.nights} {stay.nights === 1 ? 'night' : 'nights'}
                  {overdueBefore && (stay.checkOutIso ?? '') < overdueBefore ? <span className="font-medium text-danger-text"> · Past check-out date</span> : null}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {stay.roomNumber ? <RoomTag>{stay.roomNumber}</RoomTag> : <Badge tone="warning">No room yet</Badge>}
                <BalanceBadge stay={stay} />
                <Button variant="secondary" type="button" onClick={() => onOpen(stay)}>View booking</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <MoreNote shown={VISIBLE_ROWS} total={stays.length} noun="guests" />
    </Card>
  );
}

export function Dashboard({ go }: { go: (t: NavTarget) => void }) {
  const { can, canOpen } = useAuth();
  const [timelineTab, setTimelineTab] = useState<TimelineTab>('all');
  const canReadReservations = can('reservation.read');

  const loadDashboard = useCallback(async (): Promise<DashboardData> => {
    const today = todayIso();
    const none = { data: [] as ReservationRow[], total: 0 };
    const [arrivals, departures, inHouse, recent] = await Promise.all([
      canReadReservations
        ? reservationApi.list('', 'CONFIRMED', 1, LIST_SIZE, { checkInFrom: today, checkInTo: today })
        : none,
      // Anyone still checked in whose stay ends today or has already ended.
      canReadReservations ? reservationApi.list('', 'CHECKED_IN', 1, LIST_SIZE, { checkOutTo: today }) : none,
      canReadReservations ? reservationApi.list('', 'CHECKED_IN', 1, LIST_SIZE) : none,
      canReadReservations ? reservationApi.list('', undefined, 1, VISIBLE_ROWS) : none,
    ]);
    return {
      today,
      arrivals: arrivals.data,
      departures: departures.data,
      inHouse: inHouse.data,
      recent: recent.data,
    };
  }, [canReadReservations]);

  const resource = useApiResource(loadDashboard);
  const data = resource.data;

  const arrivals = useMemo(() => (data?.arrivals ?? []).map(reservationFromApi), [data]);
  const departures = useMemo(() => (data?.departures ?? []).map(reservationFromApi), [data]);
  const recent = useMemo(() => (data?.recent ?? []).map(reservationFromApi), [data]);

  const timeline = useMemo<TimelineItem[]>(() => {
    if (!data) return [];
    const leavingToday = new Set(data.departures.map((row) => row.id));
    return [
      ...data.arrivals.map((row) => ({ id: `a-${row.id}`, kind: 'arrival' as const, stay: reservationFromApi(row), time: row.checkInTime ?? null })),
      ...data.departures.map((row) => ({ id: `d-${row.id}`, kind: 'departure' as const, stay: reservationFromApi(row), time: row.checkOutTime ?? null })),
      ...data.inHouse
        .filter((row) => !leavingToday.has(row.id))
        .map((row) => ({ id: `h-${row.id}`, kind: 'in-house' as const, stay: reservationFromApi(row), time: null })),
    ];
  }, [data]);

  // Everyone in a room now, those who leave today too. "All" lists them once, under their departure.
  const inHouse = useMemo<TimelineItem[]>(
    () => (data?.inHouse ?? []).map((row) => ({ id: `h-${row.id}`, kind: 'in-house' as const, stay: reservationFromApi(row), time: null })),
    [data],
  );

  const tabKinds: Record<Exclude<TimelineTab, 'all' | 'in-house'>, TimelineKind> = {
    arrivals: 'arrival',
    departures: 'departure',
  };
  const countOf = (kind: TimelineKind) => timeline.filter((item) => item.kind === kind).length;
  const visibleTimeline = timelineTab === 'all' ? timeline : timelineTab === 'in-house' ? inHouse : timeline.filter((item) => item.kind === tabKinds[timelineTab]);

  if (resource.initialLoading) return <PageSkeleton />;

  if (resource.error || !data) {
    return (
      <div className="pms-page">
        <OpsEmpty icon={Lucide.CloudOff} title="The dashboard could not be loaded" hint={resource.error ?? 'Try again in a moment'} />
        <div className="flex justify-center">
          <Button variant="secondary" type="button" onClick={resource.refresh}>Try again</Button>
        </div>
      </div>
    );
  }

  const openBooking = (stay: Stay) =>
    go(canOpen('booking') ? { view: 'booking', focusId: stay.recordId } : { view: 'reservations', query: stay.bookingCode });
  const openDesk = () => go({ view: canOpen('front-desk') ? 'front-desk' : 'arrivals-departures' });
  const openReservations = () => go({ view: 'reservations' });

  return (
    <div className="pms-page">
      <PageHeader title="Dashboard" subtitle={longDate(data.today)} />

      <div className="grid grid-cols-1 items-start gap-3 2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Card>
          <CardTitle
            title="Today's activity"
            subtitle="Arrivals, departures and guests in house"
            action={<Button variant="secondary" type="button" onClick={openDesk}>Open front desk</Button>}
          />
          <FilterChips
            label="Show"
            value={timelineTab}
            onChange={setTimelineTab}
            options={[
              { id: 'all', label: 'All', count: timeline.length },
              { id: 'arrivals', label: 'Arrivals', count: countOf('arrival') },
              { id: 'departures', label: 'Departures', count: countOf('departure') },
              { id: 'in-house', label: 'In house', count: inHouse.length },
            ]}
          />
          {visibleTimeline.length === 0 ? (
            <OpsEmpty icon={Lucide.CalendarCheck} title="Nothing scheduled" hint="Arrivals, departures and in-house guests will show here as bookings come in" />
          ) : (
            <TableContainer className="mt-2">
              <Table className="min-w-[720px] 2xl:min-w-0">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Time</TableHeaderCell>
                    <TableHeaderCell>Guest</TableHeaderCell>
                    <TableHeaderCell>Room</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right"><span className="sr-only">Open</span></TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleTimeline.slice(0, VISIBLE_ROWS).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="tnum whitespace-nowrap">{item.time ?? <span className="text-ink-secondary">Any time</span>}</TableCell>
                      <TableCell><GuestCell stay={item.stay} /></TableCell>
                      <TableCell><RoomCell stay={item.stay} /></TableCell>
                      <TableCell><Badge tone={KIND_STYLE[item.kind].tone}>{KIND_STYLE[item.kind].status}</Badge></TableCell>
                      <TableCell className="text-right"><Button variant="secondary" type="button" onClick={() => openBooking(item.stay)}>View booking</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <MoreNote shown={VISIBLE_ROWS} total={visibleTimeline.length} noun="guests" />
        </Card>

        <Card>
          <CardTitle
            title="Recent bookings"
            subtitle="The latest bookings made across the property"
            action={<Button variant="secondary" type="button" onClick={openReservations}>View all</Button>}
          />
          {recent.length === 0 ? (
            <OpsEmpty icon={Lucide.CalendarDays} title="No reservations yet" hint="New bookings will show here as soon as they are made" />
          ) : (
            <TableContainer>
              <Table className="min-w-[720px] 2xl:min-w-0">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Guest</TableHeaderCell>
                    <TableHeaderCell>Room</TableHeaderCell>
                    <TableHeaderCell>Dates</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">Total</TableHeaderCell>
                    <TableHeaderCell className="text-right"><span className="sr-only">Open</span></TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.map((stay) => (
                    <TableRow key={stay.recordId}>
                      <TableCell><GuestCell stay={stay} /></TableCell>
                      <TableCell><RoomCell stay={stay} /></TableCell>
                      <TableCell className="whitespace-nowrap">{stay.checkIn} – {stay.checkOut}</TableCell>
                      <TableCell><Badge tone={statusTone(stay.status)}>{stay.status}</Badge></TableCell>
                      <TableCell className="tnum whitespace-nowrap text-right font-medium">{money(stay.total, stay.currencyCode)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="secondary" type="button" onClick={() => openBooking(stay)}>View booking</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <StayList
          title="Waiting to check in"
          subtitle="Guests arriving today"
          stays={arrivals}
          onOpen={openBooking}
          onAll={openReservations}
          empty={<OpsEmpty icon={Lucide.DoorOpen} title="No arrivals today" hint="Confirmed bookings arriving today will show here" />}
        />
        <StayList
          title="Waiting to check out"
          subtitle="Leaving today or already past their date"
          stays={departures}
          overdueBefore={data.today}
          onOpen={openBooking}
          onAll={openReservations}
          empty={<OpsEmpty icon={Lucide.DoorClosed} title="No departures pending" hint="Guests due to leave today will show here" />}
        />
      </div>
    </div>
  );
}
