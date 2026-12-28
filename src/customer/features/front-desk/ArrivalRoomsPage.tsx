import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, TableContainer } from '../../../shared/components/ui/display';
import { SegmentedControl } from '../../../shared/components/ui/SegmentedControl';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavTarget } from '../../../shared/config/navigation';
import { deskApi, type Arrival } from '../../../shared/services/deskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { shiftDate } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { ChooseRoomPanel } from './ChooseRoomPanel';
import { StatusTag } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { guestsText, hotelToday, longDay, plural, stayText } from './deskText';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { useKept } from '../../../shared/navigation/address';

type Room = Arrival['rooms'][number];

export function ArrivalRoomsPage({ go }: { go: (target: NavTarget) => void }) {
  const { can } = useAuth();
  const today = hotelToday();
  const tomorrow = shiftDate(today, 1);
  const [date, setDate] = useKept('date', today);
  const rooms = useApiResource(() => deskApi.arrivalRooms(date), [date]);
  const [open, setOpen] = useState<{ arrival: Arrival; lineId: string } | null>(null);
  const { busy, error, run, dialog } = useDeskChange();
  const edit = can('reservation.update');
  const lines = (rooms.data?.arrivals ?? []).flatMap((arrival) => arrival.rooms.map((line) => ({ arrival, line })));
  const missing = lines.filter(({ line }) => !line.roomChosen).length;

  const chooseAll = () => run(async () => {
    const result = await deskApi.chooseAll(date);
    toast.success('Rooms are chosen', { detail: `${plural(result.changed, 'room')} changed${result.left > 0 ? `, ${result.left} could not get one` : ''}` });
    rooms.refresh();
  });
  const room = (line: Room) => {
    const now = line.choices.find((item) => item.number === line.roomNumber);
    if (!line.roomChosen || !line.roomNumber) return <span className="font-medium text-warning-text">No room yet</span>;
    return (
      <span className="flex flex-wrap items-center gap-2">
        <RoomTag>{line.roomNumber}</RoomTag>
        {line.roomLocked ? <span className="inline-flex items-center gap-1 text-label text-ink-secondary"><Lucide.Lock size={14} aria-hidden="true" />Promised</span> : null}
        {now ? <Badge tone={now.clean ? 'success' : 'warning'}>{now.housekeeping.name}</Badge> : null}
      </span>
    );
  };
  const guest = (arrival: Arrival) => (
    <div className="pms-pair">
      <Button variant="bare" className="block cursor-pointer text-left text-body font-medium text-ink hover:underline" onClick={() => go({ view: 'new-reservation', focusId: arrival.id, mode: 'view' })}>{arrival.guestName}</Button>
      <p className="flex flex-wrap items-center gap-2 text-label text-ink-secondary">{arrival.bookingCode}{arrival.checkInTime ? ` · about ${arrival.checkInTime}` : ''}{arrival.status === 'DRAFT' ? <StatusTag status="DRAFT" /> : null}</p>
    </div>
  );
  const action = (arrival: Arrival, line: Room) => edit ? <Button variant={line.roomChosen ? 'secondary' : 'primary'} onClick={() => setOpen({ arrival, lineId: line.id })}>{line.roomChosen ? 'Change' : 'Choose a room'}</Button> : null;

  return (
    <div className="pms-page">
      <PageHeader title="Rooms for arrivals" subtitle={rooms.data ? `${longDay(date)} · ${missing === 0 ? 'every arrival has a room' : `${plural(missing, 'room')} to choose`}` : longDay(date)} action={<>
        {edit ? <Button variant="primary" icon={<Lucide.WandSparkles size={16} />} disabled={busy || lines.length === 0} onClick={() => void chooseAll()}>{busy ? 'Choosing…' : 'Choose rooms for all'}</Button> : null}
      </>} />
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl options={[{ id: today, label: 'Today', Icon: Lucide.CalendarCheck }, { id: tomorrow, label: 'Tomorrow', Icon: Lucide.CalendarPlus }]} value={date} onChange={setDate} label="Day" />
        <TextField type="date" aria-label="Another day" className="!w-40" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {error || rooms.error ? <StepNotice tone="danger" text={error || rooms.error!} /> : null}
      {!rooms.data ? (rooms.error ? null : <PanelLoadState label="Reading the arrivals" />) : lines.length === 0 ? <Card><EmptyNote>Nobody arrives on this day</EmptyNote></Card> : (
        <Card>
          <ul className="pms-rows md:hidden">
            {lines.map(({ arrival, line }) => (
              <li key={line.id} className="text-body">
                {guest(arrival)}
                <p className="mt-1 text-ink">{line.roomCategory} · {stayText(arrival)}</p>
                {arrival.specialRequests ? <p className="text-label text-ink-secondary">{arrival.specialRequests}</p> : null}
                <div className="mt-1 flex items-center justify-between gap-2">{room(line)}{action(arrival, line)}</div>
              </li>
            ))}
          </ul>
          <TableContainer className="hidden md:block"><Table>
            <TableHeader><TableRow>{['Arrival', 'Stay', 'Wants', 'Room'].map((name) => <TableHeaderCell key={name} scope="col">{name}</TableHeaderCell>)}<TableHeaderCell scope="col"><span className="sr-only">Actions</span></TableHeaderCell></TableRow></TableHeader>
            <TableBody>
              {lines.map(({ arrival, line }) => (
                <TableRow key={line.id}>
                  <TableCell>{guest(arrival)}</TableCell>
                  <TableCell className="text-ink">{stayText(arrival)}</TableCell>
                  <TableCell className="max-w-72"><p className="text-ink">{line.roomCategory} · {guestsText(line)}</p>{arrival.specialRequests ? <p className="break-words text-label text-ink-secondary">{arrival.specialRequests}</p> : null}</TableCell>
                  <TableCell>{room(line)}</TableCell>
                  <TableCell className="text-right">{action(arrival, line)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table></TableContainer>
        </Card>
      )}
      {open ? <ChooseRoomPanel arrival={open.arrival} lineId={open.lineId} onDone={rooms.refresh} onClose={() => setOpen(null)} /> : null}
      {dialog}
    </div>
  );
}
