import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { Button } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavTarget } from '../../../shared/config/navigation';
import { deskApi, type Booking, type DeskToday } from '../../../shared/services/deskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { StayStepButton } from '../reservations/StayStepControls';
import { StepNotice } from '../reservations/StayStepParts';
import { ChooseRoomFor } from './ChooseRoomPanel';
import { ConfirmBookingDialog } from './DeskDialogs';
import { ChangeStayDialog } from './ChangeStayDialog';
import { EmptyNote, GuaranteeTag, PageHead, StatusTag } from './DeskParts';
import { day as shortDay, longDay, needsRoom, plural, roomText, rupees, stayBooking, when } from './deskText';

type Tab = 'arrivals' | 'departures' | 'inHouse' | 'holds';
type Asking = { row: Booking; what: 'room' | 'extend' | 'confirm' };

export function FrontDeskPage({ go }: { go: (target: NavTarget) => void }) {
  const { can } = useAuth();
  const desk = useApiResource(() => deskApi.today(), []);
  const [tab, setTab] = useState<Tab>('arrivals');
  const [asking, setAsking] = useState<Asking | null>(null);
  const day = desk.data;
  const open = (row: Booking) => go({ view: 'booking', focusId: row.id });
  const close = () => setAsking(null);

  return (
    <div className="pms-page gap-4">
      <PageHead title="Front desk" subtitle={day ? longDay(day.date) : 'Today'}>
        <Button variant="secondary" icon={<Lucide.RefreshCw size={16} />} onClick={desk.refresh}>Refresh</Button>
        {can('reservation.create') ? <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => go({ view: 'new-reservation' })}>New booking</Button> : null}
      </PageHead>
      {desk.error ? <StepNotice tone="danger" text={desk.error} /> : null}
      {!day ? (desk.error ? null : <PanelLoadState label="Reading today" lines={6} />) : (
        <>
          <SummaryStrip
            label="Today in numbers" columns="md:grid-cols-3 xl:grid-cols-6"
            items={[
              { label: 'To arrive', value: String(day.arrivals.length), hint: `${day.arrivals.filter(needsRoom).length} without a room`, icon: Lucide.LogIn, tone: 'success' },
              { label: 'To leave', value: String(day.departures.length), hint: 'Leaving today', icon: Lucide.LogOut, tone: 'warning' },
              { label: 'Staying tonight', value: String(day.inHouse.filter((row) => row.checkOut > day.date).length), hint: 'Already in house', icon: Lucide.BedDouble, tone: 'info' },
              { label: 'Should have left', value: String(day.overdue.length), hint: day.overdue.length > 0 ? 'Extend or check out' : 'Nobody', icon: Lucide.AlarmClock, tone: day.overdue.length > 0 ? 'danger' : 'primary' },
              { label: 'Holds ending', value: String(day.holdsEndingToday.length), hint: `Today, of ${day.holds.length} on hold`, icon: Lucide.Hourglass, tone: 'warning' },
              { label: 'Rooms free', value: `${day.roomsFree} of ${day.rooms}`, hint: 'Tonight', icon: Lucide.DoorOpen, tone: 'primary' },
            ]}
          />
          {day.overdue.map((row) => (
            <div key={row.id} role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3">
              <p className="min-w-0 flex-1 basis-64 text-body text-danger-text">
                <strong>Room {row.rooms.map((line) => line.roomNumber).filter(Boolean).join(', ')}, {row.guestName}</strong>, should have left {row.nightsOver === 1 ? 'yesterday' : `${row.nightsOver} days ago`}. Extend the stay or check out.
              </p>
              {can('reservation.update') ? <Button variant="secondary" onClick={() => setAsking({ row, what: 'extend' })}>Extend the stay</Button> : null}
              <StayStepButton inList booking={stayBooking(row)} onDone={desk.refresh} />
            </div>
          ))}
          <TodayCard day={day} tab={tab} onTab={setTab} open={open} onAsk={setAsking} onDone={desk.refresh} go={go} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle icon={Lucide.LogOut} title="Leaving today" />
              {day.departures.length === 0 ? <EmptyNote>Nobody leaves today.</EmptyNote> : (
                <ul className="divide-y divide-divider">
                  {day.departures.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center gap-3 py-2">
                      <Who row={row} open={open} note={`Room ${row.rooms.map((line) => line.roomNumber).filter(Boolean).join(', ')} · ${Number(row.balance) > 0 ? `${rupees(row.balance)} to pay` : 'paid'}`} />
                      <StayStepButton inList booking={stayBooking(row)} onDone={desk.refresh} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardTitle icon={Lucide.Hourglass} title="Holds ending today" action={<Button variant="secondary" onClick={() => go({ view: 'holds' })}>Open holds</Button>} />
              {day.holdsEndingToday.length === 0 ? <EmptyNote>No hold ends today.</EmptyNote> : (
                <ul className="divide-y divide-divider">
                  {day.holdsEndingToday.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center gap-3 py-2">
                      <Who row={row} open={open} note={`${roomText(row).type} · ${row.releaseAt ? `ends ${when(row.releaseAt)}` : 'no end time yet'}`} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
      {asking?.what === 'room' ? <ChooseRoomFor booking={asking.row} onDone={desk.refresh} onClose={close} /> : null}
      {asking?.what === 'extend' ? <ChangeStayDialog row={asking.row} onDone={desk.refresh} onClose={close} /> : null}
      {asking?.what === 'confirm' ? <ConfirmBookingDialog row={asking.row} onDone={desk.refresh} onClose={close} /> : null}
    </div>
  );
}

function Who({ row, note, open }: { row: Booking; note?: string; open: (row: Booking) => void }) {
  return (
    <div className="min-w-0 flex-1 basis-40">
      <button type="button" className="block max-w-full cursor-pointer truncate text-left text-body font-medium text-ink hover:underline" onClick={() => open(row)}>{row.guestName}</button>
      <p className="break-words text-label text-ink-secondary">{note ?? `${row.bookingCode}${row.checkInTime ? ` · about ${row.checkInTime}` : ''}`}</p>
    </div>
  );
}

function TodayCard({ day, tab, onTab, open, onAsk, onDone, go }: {
  day: DeskToday; tab: Tab; onTab: (tab: Tab) => void; open: (row: Booking) => void; onAsk: (asking: Asking) => void; onDone: () => void; go: (target: NavTarget) => void;
}) {
  const { can } = useAuth();
  const lists: Record<Tab, { rows: Booking[]; empty: string }> = {
    arrivals: { rows: day.arrivals, empty: 'Nobody arrives today.' },
    departures: { rows: [...day.overdue, ...day.departures], empty: 'Nobody leaves today.' },
    inHouse: { rows: day.inHouse, empty: 'Nobody is in house.' },
    holds: { rows: [...day.holds, ...day.waitlist], empty: 'Nothing is on hold or on the waitlist.' },
  };
  const { rows, empty } = lists[tab];
  const step = (row: Booking) => {
    if (row.status === 'WAITLIST') return <Button variant="secondary" onClick={() => go({ view: 'holds' })}>Open waitlist</Button>;
    if (row.status === 'DRAFT') return can('reservation.update') ? <Button variant="primary" onClick={() => onAsk({ row, what: 'confirm' })}>Confirm</Button> : null;
    if (row.status === 'CONFIRMED' && needsRoom(row)) return can('reservation.update') ? <Button variant="primary" onClick={() => onAsk({ row, what: 'room' })}>Assign room</Button> : null;
    return <StayStepButton inList booking={stayBooking(row)} onDone={onDone} />;
  };
  const tags = (row: Booking) => {
    const due = Number(row.advanceDue ?? 0) - Number(row.paid);
    return (
      <span className="flex flex-wrap gap-1">
        {row.status === 'CONFIRMED' ? null : <StatusTag status={row.status} />}
        {row.status === 'CONFIRMED' && row.checkIn < day.date ? <Badge size="sm" tone="danger">Was due {shortDay(row.checkIn)}</Badge> : null}
        {row.guarantee === 'ADVANCE' && due > 0 ? <Badge size="sm" tone="warning">{rupees(due)} advance open</Badge> : <GuaranteeTag row={row} />}
        {row.releaseAt ? <Badge size="sm" tone="warning">Let go {when(row.releaseAt)}</Badge> : null}
      </span>
    );
  };
  const clean = (row: Booking) => {
    const lines = row.rooms.filter((line) => line.roomChosen && line.housekeeping);
    return lines.length === 0 ? <span className="text-ink-secondary">–</span> : lines.map((line) => <Badge key={line.id} size="sm" tone={line.housekeeping!.ready ? 'success' : 'warning'}>{line.housekeeping!.name}</Badge>);
  };
  return (
    <Card>
      <CardTitle icon={Lucide.CalendarDays} title={`Today, ${longDay(day.date)}`} />
      <PageTabs<Tab>
        label="Today's lists" idPrefix="desk" panelId="desk-panel" active={tab} onChange={onTab}
        tabs={[
          { id: 'arrivals', label: 'Arrivals', badge: day.arrivals.length }, { id: 'departures', label: 'Departures', badge: day.departures.length + day.overdue.length },
          { id: 'inHouse', label: 'In house', badge: day.inHouse.length }, { id: 'holds', label: 'Holds and waitlist', badge: day.holds.length + day.waitlist.length },
        ]}
      />
      <div id="desk-panel" role="tabpanel" aria-labelledby={`desk-tab-${tab}`} className="mt-3">
        {rows.length === 0 ? <EmptyNote>{empty}</EmptyNote> : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-body">
                <thead className="text-label text-ink-secondary">
                  <tr className="border-b border-divider">{['Guest and booking', 'Room', 'Housekeeping', tab === 'arrivals' ? 'Before check-in' : 'Status', 'To pay', 'Next step'].map((name) => <th key={name} scope="col" className={`px-2 py-2 font-medium ${name === 'To pay' || name === 'Next step' ? 'text-right' : ''}`}>{name}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-divider last:border-0">
                      <td className="max-w-60 px-2 py-3"><Who row={row} open={open} /></td>
                      <td className="px-2 py-3">{needsRoom(row) ? <p className="font-medium text-warning-text">{roomText(row).main}</p> : <RoomTag>{roomText(row).main}</RoomTag>}<p className="mt-1 text-label text-ink-secondary">{roomText(row).type}</p></td>
                      <td className="px-2 py-3">{clean(row)}</td>
                      <td className="px-2 py-3">{tags(row)}</td>
                      <td className="tnum whitespace-nowrap px-2 py-3 text-right font-medium text-ink">{rupees(row.balance)}</td>
                      <td className="px-2 py-3"><span className="flex justify-end">{step(row)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="flex flex-col gap-2 md:hidden">
              {rows.map((row) => (
                <li key={row.id} className="rounded-xl border border-border p-3">
                  <div className="flex items-start justify-between gap-3"><Who row={row} open={open} /><span className="tnum flex-none text-body font-semibold text-ink">{rupees(row.balance)}</span></div>
                  <p className="mt-1 text-body">{needsRoom(row) ? <span className="text-warning-text">{roomText(row).main}</span> : <RoomTag>{roomText(row).main}</RoomTag>} <span className="text-label text-ink-secondary">{roomText(row).type}</span></p>
                  <div className="mt-2 flex flex-wrap items-center gap-1">{needsRoom(row) ? null : clean(row)}{tags(row)}</div>
                  <div className="mt-3 [&_button]:w-full [&_button]:justify-center">{step(row)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="sr-only" role="status">{plural(rows.length, 'booking')}</p>
      </div>
    </Card>
  );
}
