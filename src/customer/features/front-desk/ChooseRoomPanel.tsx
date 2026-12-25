import { useState } from 'react';
import { RadioChoices } from '../../../shared/components/ui/controls';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { Badge } from '../../../shared/components/ui/display';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Button, Checkbox } from '../../../shared/components/ui/primitives';
import { deskApi, type Arrival, type RoomOption } from '../../../shared/services/deskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { useDeskChange } from './deskHooks';
import { day, stayText } from './deskText';

/** Picks the room of one room line. The first free and clean room is marked as the best match. */
export function ChooseRoomPanel({ arrival, lineId, onDone, onClose }: { arrival: Arrival; lineId: string; onDone: () => void; onClose: () => void }) {
  const line = arrival.rooms.find((room) => room.id === lineId) ?? arrival.rooms[0]!;
  const best = line.choices.find((room) => !room.problem && room.clean && !room.occupied) ?? line.choices.find((room) => !room.problem);
  const current = line.choices.find((room) => room.number === line.roomNumber && !room.problem);
  const [picked, setPicked] = useState(line.roomChosen && current ? current.number : (best?.number ?? ''));
  const [lock, setLock] = useState(line.roomLocked);
  const { busy, error, run, dialog } = useDeskChange();

  // A promised room is only changed after the promise is taken back.
  const locked = line.roomLocked && picked !== line.roomNumber;

  const save = () => run(async (overrideReason) => {
    if (locked) await deskApi.chooseRoom(arrival.id, line.id, { roomNumber: line.roomNumber!, lock: false });
    await deskApi.chooseRoom(arrival.id, line.id, { roomNumber: picked, lock, overrideReason });
    toast.success(`Room ${picked} is chosen`, { detail: `${arrival.guestName}${lock ? ' · promised to the guest' : ''}` });
    onClose();
    onDone();
  });
  const about = (room: RoomOption) => room.problem ?? [`Floor ${room.floor}`, room.freeUntil ? `free until ${day(room.freeUntil)}` : 'free after the stay too', room.occupied ? 'a guest leaves today' : ''].filter(Boolean).join(' · ');

  return (
    <>
      <Drawer
        open onClose={onClose} title={`Room for ${arrival.guestName}`} subtitle={`${line.roomCategory ?? 'Room'} · ${stayText(arrival)}`}
        footer={<><Button variant="secondary" onClick={onClose}>Go back</Button><Button variant="primary" disabled={busy || !picked || (locked && lock)} onClick={() => void save()}>{busy ? 'Saving…' : picked ? `Use room ${picked}` : 'Use this room'}</Button></>}
      >
        <div className="flex flex-col gap-2">
          {arrival.specialRequests ? <StepNotice tone="info" text={`Asks for: ${arrival.specialRequests}`} /> : null}
          {line.choices.length === 0 ? <StepNotice tone="warning" text="There is no room of this type." /> : null}
          <RadioChoices
            cards
            hideLabel
            label="Rooms"
            value={picked ?? ''}
            onChange={setPicked}
            options={line.choices.map((room) => ({
              value: room.number,
              title: <RoomTag>{room.number}</RoomTag>,
              text: about(room),
              disabled: !!room.problem,
              end: (
                <span className="flex flex-none flex-wrap justify-end gap-1">
                  {room.number === best?.number ? <Badge tone="info">Best match</Badge> : null}
                  <Badge tone={room.clean ? 'success' : 'warning'}>{room.housekeeping.name}</Badge>
                </span>
              ),
            }))}
          />
          <Checkbox checked={lock} onChange={(e) => setLock(e.target.checked)} label="Promise this room to the guest (lock it)" />
          {locked ? (
            <StepNotice tone="warning" text={lock
              ? `Room ${line.roomNumber} is promised to the guest. Untick the promise to choose another room.`
              : `This takes the promise of room ${line.roomNumber} back.`} />
          ) : null}
          {error ? <StepNotice tone="danger" text={error} /> : null}
        </div>
      </Drawer>
      {dialog}
    </>
  );
}

/** The same panel for a booking opened from another screen. */
export function ChooseRoomFor({ booking, lineId, onDone, onClose }: { booking: { id: string; checkIn: string; guestName: string }; lineId?: string; onDone: () => void; onClose: () => void }) {
  const rooms = useApiResource(() => deskApi.arrivalRooms(booking.checkIn), [booking.id, booking.checkIn]);
  const arrival = rooms.data?.arrivals.find((item) => item.id === booking.id);
  if (!arrival) {
    return (
      <Drawer open onClose={onClose} title={`Room for ${booking.guestName}`}>
        {rooms.error ? <StepNotice tone="danger" text={rooms.error} /> : rooms.data ? <StepNotice tone="info" text="This booking no longer waits for a room." /> : <p role="status" className="text-body text-ink-secondary">Looking for rooms…</p>}
      </Drawer>
    );
  }
  return <ChooseRoomPanel arrival={arrival} lineId={lineId ?? (arrival.rooms.find((room) => !room.roomChosen) ?? arrival.rooms[0]!).id} onDone={onDone} onClose={onClose} />;
}
