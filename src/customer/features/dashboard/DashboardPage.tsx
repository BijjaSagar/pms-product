import { useCallback, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import type { NavTarget } from '../../../shared/config/navigation';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { reservationFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { Avatar, Badge, TableActionBtn, TableContainer } from '../../../shared/components/ui/display';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { Button } from '../../../shared/components/ui/primitives';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { todayIso } from '../../../shared/utils/date';
import { Empty, Panel } from './dashboardParts';
import { TABLE_CLASS, longDate } from './dashboardText';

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
    <div className="flex items-center gap-2">
      <Avatar name={stay.guest} size={30} />
      <div className="min-w-0">
        <span className="block max-w-[150px] truncate text-label font-medium text-ink">{stay.guest}</span>
        <span className="block font-mono text-label text-ink-secondary">{stay.bookingCode}</span>
      </div>
    </div>
  );
}

function RoomCell({ stay }: { stay: Stay }) {
  return (
    <>
      {stay.roomNumber ? <RoomTag>{stay.roomNumber}</RoomTag> : <Badge size="sm" tone="warning">No room yet</Badge>}
      <span className="mt-1 block text-label text-ink-secondary">{stay.roomType}</span>
    </>
  );
}

function BalanceCell({ stay }: { stay: Stay }) {
  const due = balanceOf(stay);
  return due > 0 ? (
    <Badge size="sm" tone="warning">Due {money(due, stay.currencyCode)}</Badge>
  ) : (
    <Badge size="sm" tone="success">Paid</Badge>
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

  const tabKinds: Record<Exclude<TimelineTab, 'all'>, TimelineKind> = {
    arrivals: 'arrival',
    departures: 'departure',
    'in-house': 'in-house',
  };
  const countOf = (kind: TimelineKind) => timeline.filter((item) => item.kind === kind).length;
  const visibleTimeline = timelineTab === 'all' ? timeline : timeline.filter((item) => item.kind === tabKinds[timelineTab]);

  if (resource.initialLoading) return <PageSkeleton />;

  if (resource.error || !data) {
    return (
      <div className="pms-page text-label">
        <Empty icon={Lucide.CloudOff} title="The dashboard could not be loaded" hint={resource.error ?? 'Try again in a moment.'} />
        <div className="flex justify-center">
          <Button variant="secondary" type="button" onClick={resource.refresh}>Try again</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pms-page text-label">
      {/* ================= 1. PAGE HEADER ================= */}
      <header>
        <h1>{longDate(data.today)}</h1>
        <p className="mt-1 text-body text-ink-secondary">Who arrives, who leaves and who is staying</p>
      </header>

      {/* ================= 2. TIMELINE & FRONT DESK ================= */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Today's movements */}
        <div className="pms-card p-5 lg:col-span-6">
          <div>
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-divider pb-4">
              <div className="flex min-w-0 items-center gap-2">
                <div>
                  <h2 className="text-title font-semibold text-ink">Today&apos;s activity</h2>
                  <p className="mt-0.5 text-label text-ink-secondary">Arrivals, departures and guests in house</p>
                </div>
              </div>
              <Button variant="secondary" type="button" onClick={() => go({ view: canOpen('front-desk') ? 'front-desk' : 'arrivals-departures' })} className="flex flex-none items-center gap-1">
                <span>Front desk</span>
                <Lucide.ArrowRight size={16} />
              </Button>
            </div>

            <div className="mb-2">
              <PageTabs
                label="Today's activity"
                idPrefix="today"
                panelId="today-panel"
                active={timelineTab}
                onChange={setTimelineTab}
                tabs={[
                  { id: 'all', label: 'All', badge: timeline.length },
                  { id: 'arrivals', label: 'Arrivals', badge: countOf('arrival') },
                  { id: 'departures', label: 'Departures', badge: countOf('departure') },
                  { id: 'in-house', label: 'In house', badge: countOf('in-house') },
                ]}
              />
            </div>

            <div id="today-panel" role="tabpanel" aria-labelledby={`today-tab-${timelineTab}`}>
            {visibleTimeline.length === 0 ? (
              <Empty icon={Lucide.CalendarCheck} title="Nothing scheduled" hint="Arrivals, departures and in-house guests will show here as bookings come in." />
            ) : (
              <ul className="flex flex-col divide-y divide-hairline">
                {visibleTimeline.slice(0, VISIBLE_ROWS).map((item) => (
                  <li key={item.id} className="flex items-center gap-4 py-3">
                    <span className="tnum w-12 flex-none text-label text-ink-secondary">{item.time ?? 'Any time'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-medium text-ink">{item.stay.guest}</span>
                      <span className="block truncate text-label text-ink-secondary">{item.stay.bookingCode} · {item.stay.roomType}</span>
                    </span>
                    <span className="flex flex-none flex-wrap items-center justify-end gap-2">
                      {item.stay.roomNumber ? <RoomTag>{item.stay.roomNumber}</RoomTag> : <Badge size="sm" tone="warning">No room yet</Badge>}
                      <Badge size="sm" tone={KIND_STYLE[item.kind].tone}>{KIND_STYLE[item.kind].status}</Badge>
                      <Button variant="secondary" onClick={() => go({ view: 'reservations', query: item.stay.bookingCode })}>View booking</Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-divider pt-4 text-label text-ink-secondary">
            <span className="font-medium">
              Showing {Math.min(visibleTimeline.length, VISIBLE_ROWS)} of {visibleTimeline.length} activities
            </span>
            <Button variant="secondary" type="button" onClick={() => go({ view: canOpen('front-desk') ? 'front-desk' : 'arrivals-departures' })} className="flex flex-none items-center gap-1">
              <span>Movement report</span>
              <Lucide.ArrowRight size={14} />
            </Button>
          </div>
        </div>

        {/* Pending check-ins and check-outs */}
        <div className="flex h-full flex-col gap-5 lg:col-span-6">
          <Panel
            icon={Lucide.DoorOpen}
            title="Waiting to check in"
            count={String(arrivals.length)}
            subtitle="Guests arriving today"
            actionLabel="Reservations"
            onAction={() => go({ view: 'reservations' })}
            footer={`Showing ${Math.min(arrivals.length, VISIBLE_ROWS)} of ${arrivals.length} expected arrivals today`}
          >
            {arrivals.length === 0 ? (
              <Empty icon={Lucide.DoorOpen} title="No arrivals today" hint="Confirmed bookings arriving today will show here." />
            ) : (
              <TableContainer>
                <table className={TABLE_CLASS}>
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap text-center text-label font-medium">#</th>
                      <th className="whitespace-nowrap text-label font-medium">Guest and booking</th>
                      <th className="whitespace-nowrap text-label font-medium">Room</th>
                      <th className="whitespace-nowrap text-label font-medium">Stay</th>
                      <th className="whitespace-nowrap text-center text-label font-medium">Balance</th>
                      <th className="whitespace-nowrap pr-4 text-right text-label font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {arrivals.slice(0, VISIBLE_ROWS).map((stay, index) => (
                      <tr key={stay.recordId}>
                        <td className="whitespace-nowrap text-center text-label font-medium text-ink-secondary">{index + 1}</td>
                        <td className="whitespace-nowrap"><GuestCell stay={stay} /></td>
                        <td className="whitespace-nowrap"><RoomCell stay={stay} /></td>
                        <td className="whitespace-nowrap">
                          <span className="block text-label text-ink-secondary">{stay.checkIn} – {stay.checkOut} ({stay.nights}n)</span>
                        </td>
                        <td className="whitespace-nowrap text-center"><BalanceCell stay={stay} /></td>
                        <td className="whitespace-nowrap pr-2 text-right">
                          <Button variant="secondary" type="button" onClick={() => go({ view: 'reservations', query: stay.bookingCode })} className="inline-flex cursor-pointer items-center gap-2">
                            <span>View booking</span>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableContainer>
            )}
          </Panel>

          <Panel
            icon={Lucide.DoorClosed}
            title="Waiting to check out"
            count={String(departures.length)}
            subtitle="Checked-in guests leaving today or already past their date"
            actionLabel="Reservations"
            onAction={() => go({ view: 'reservations' })}
            footer={`Showing ${Math.min(departures.length, VISIBLE_ROWS)} of ${departures.length} departures pending`}
          >
            {departures.length === 0 ? (
              <Empty icon={Lucide.DoorClosed} title="No departures pending" hint="Guests due to leave today will show here." />
            ) : (
              <TableContainer>
                <table className={TABLE_CLASS}>
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap text-center text-label font-medium">#</th>
                      <th className="whitespace-nowrap text-label font-medium">Guest and booking</th>
                      <th className="whitespace-nowrap text-label font-medium">Room</th>
                      <th className="whitespace-nowrap text-label font-medium">Stay</th>
                      <th className="whitespace-nowrap text-center text-label font-medium">Balance</th>
                      <th className="whitespace-nowrap pr-4 text-right text-label font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departures.slice(0, VISIBLE_ROWS).map((stay, index) => (
                      <tr key={stay.recordId}>
                        <td className="whitespace-nowrap text-center text-label font-medium text-ink-secondary">{index + 1}</td>
                        <td className="whitespace-nowrap"><GuestCell stay={stay} /></td>
                        <td className="whitespace-nowrap"><RoomCell stay={stay} /></td>
                        <td className="whitespace-nowrap">
                          <span className="block text-label text-ink-secondary">{stay.checkIn} – {stay.checkOut} ({stay.nights}n)</span>
                          {(stay.checkOutIso ?? '') < data.today && <span className="text-micro font-medium text-danger-text">Past check-out date</span>}
                        </td>
                        <td className="whitespace-nowrap text-center"><BalanceCell stay={stay} /></td>
                        <td className="whitespace-nowrap pr-4 text-right">
                          <Button variant="secondary" type="button" onClick={() => go({ view: 'reservations', query: stay.bookingCode })} className="inline-flex cursor-pointer items-center gap-2">
                            <span>View booking</span>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableContainer>
            )}
          </Panel>
        </div>
      </div>

      {/* ================= 3. RECENT RESERVATIONS ================= */}
      <Panel
        icon={Lucide.CalendarDays}
        title="Recent bookings"
        count={String(recent.length)}
        subtitle="Most recently created bookings across the property"
        actionLabel="View all"
        onAction={() => go({ view: 'reservations' })}
        footer={`Showing ${recent.length} recent bookings`}
      >
        {recent.length === 0 ? (
          <Empty icon={Lucide.CalendarDays} title="No reservations yet" hint="New bookings will show here as soon as they are made." />
        ) : (
          <TableContainer>
            <table className={TABLE_CLASS}>
              <thead>
                <tr>
                  <th className="w-8 whitespace-nowrap text-center text-label font-medium">#</th>
                  <th className="whitespace-nowrap text-label font-medium">Guest and booking</th>
                  <th className="whitespace-nowrap text-label font-medium">Room &amp; dates</th>
                  <th className="whitespace-nowrap text-center text-label font-medium">Status</th>
                  <th className="whitespace-nowrap text-right text-label font-medium">Total</th>
                  <th className="w-12 whitespace-nowrap pr-4 text-right text-label font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((stay, index) => (
                  <tr key={stay.recordId}>
                    <td className="whitespace-nowrap text-center text-label font-medium text-ink-secondary">{index + 1}</td>
                    <td className="whitespace-nowrap"><GuestCell stay={stay} /></td>
                    <td className="whitespace-nowrap">
                      <span className="block text-label font-medium text-ink">{stay.room}</span>
                      <span className="block text-label text-ink-secondary">{stay.checkIn} – {stay.checkOut}</span>
                    </td>
                    <td className="whitespace-nowrap text-center">
                      <Badge size="sm" tone={statusTone(stay.status)}>{stay.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap text-right font-mono text-label font-semibold text-ink">{money(stay.total, stay.currencyCode)}</td>
                    <td className="whitespace-nowrap pr-4 text-right">
                      <div className="flex items-center justify-end">
                        <TableActionBtn icon={Lucide.Eye} title="Open reservation" onClick={() => go({ view: 'reservations', query: stay.bookingCode })} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        )}
      </Panel>
    </div>
  );
}
