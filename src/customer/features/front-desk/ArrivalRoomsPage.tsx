import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card } from '../../../shared/components/ui/display';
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
import { EmptyNote, PageHead, StatusTag } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { guestsText, hotelToday, longDay, plural, stayText } from './deskText';

type Room = Arrival['rooms'][number];

export function ArrivalRoomsPage({ go }: { go: (target: NavTarget) => void }) {
  const { can } = useAuth();
  const today = hotelToday();
  const tomorrow = shiftDate(today, 1);
  const [date, setDate] = useState(today);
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
        {now ? <Badge size="sm" tone={now.clean ? 'success' : 'warning'}>{now.housekeeping.name}</Badge> : null}
      </span>
    );
  };
  const guest = (arrival: Arrival) => (
    <>
      <button type="button" className="block cursor-pointer text-left text-body font-medium text-ink hover:underline" onClick={() => go({ view: 'booking', focusId: arrival.id })}>{arrival.guestName}</button>
      <p className="flex flex-wrap items-center gap-2 text-label text-ink-secondary">{arrival.bookingCode}{arrival.checkInTime ? ` · about ${arrival.checkInTime}` : ''}{arrival.status === 'DRAFT' ? <StatusTag status="DRAFT" /> : null}</p>
    </>
  );
  const action = (arrival: Arrival, line: Room) => edit ? <Button variant={line.roomChosen ? 'secondary' : 'primary'} onClick={() => setOpen({ arrival, lineId: line.id })}>{line.roomChosen ? 'Change' : 'Choose a room'}</Button> : null;

  return (
    <div className="pms-page gap-4">
      <PageHead title="Rooms for arrivals" subtitle={rooms.data ? `${longDay(date)} · ${missing === 0 ? 'every arrival has a room' : `${plural(missing, 'room')} to choose`}` : longDay(date)}>
        {edit ? <Button variant="primary" icon={<Lucide.WandSparkles size={16} />} disabled={busy || lines.length === 0} onClick={() => void chooseAll()}>{busy ? 'Choosing…' : 'Choose rooms for all'}</Button> : null}
      </PageHead>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl options={[{ id: today, label: 'Today', Icon: Lucide.CalendarCheck }, { id: tomorrow, label: 'Tomorrow', Icon: Lucide.CalendarPlus }]} value={date} onChange={setDate} label="Day" />
        <TextField type="date" aria-label="Another day" className="!w-40" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {error || rooms.error ? <StepNotice tone="danger" text={error || rooms.error!} /> : null}
      {!rooms.data ? (rooms.error ? null : <PanelLoadState label="Reading the arrivals" />) : lines.length === 0 ? <Card><EmptyNote>Nobody arrives on this day.</EmptyNote></Card> : (
        <Card>
          <table className="hidden w-full text-left text-body md:table">
            <thead className="text-label text-ink-secondary"><tr className="border-b border-divider">{['Arrival', 'Stay', 'Wants', 'Room'].map((name) => <th key={name} scope="col" className="px-2 py-2 font-medium">{name}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {lines.map(({ arrival, line }) => (
                <tr key={line.id} className="border-b border-divider last:border-0">
                  <td className="px-2 py-3">{guest(arrival)}</td>
                  <td className="px-2 py-3 text-ink">{stayText(arrival)}</td>
                  <td className="max-w-72 px-2 py-3"><p className="text-ink">{line.roomCategory} · {guestsText(line)}</p>{arrival.specialRequests ? <p className="break-words text-label text-ink-secondary">{arrival.specialRequests}</p> : null}</td>
                  <td className="px-2 py-3">{room(line)}</td>
                  <td className="px-2 py-3 text-right">{action(arrival, line)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="flex flex-col gap-2 md:hidden">
            {lines.map(({ arrival, line }) => (
              <li key={line.id} className="rounded-xl border border-border p-3 text-body">
                {guest(arrival)}
                <p className="mt-1 text-ink">{line.roomCategory} · {stayText(arrival)}</p>
                {arrival.specialRequests ? <p className="text-label text-ink-secondary">{arrival.specialRequests}</p> : null}
                <div className="mt-2 flex items-center justify-between gap-3">{room(line)}{action(arrival, line)}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {open ? <ChooseRoomPanel arrival={open.arrival} lineId={open.lineId} onDone={rooms.refresh} onClose={() => setOpen(null)} /> : null}
      {dialog}
    </div>
  );
}
