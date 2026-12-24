import { useEffect, useState } from 'react';
import { Badge } from '../shared/components/ui/display';
import { Modal } from '../shared/components/ui/overlays';
import { Button } from '../shared/components/ui/primitives';
import { usePos } from './posContext';

/** Picks the occupied room an order is for. A room that already has an order in this outlet opens that one. */
export function RoomDialog({ outletId, onOpen, onClose }: { outletId: string; onOpen: (orderId: string) => void; onClose: () => void }) {
  const { takeaways, roomsInHouse, startOrder } = usePos();
  const [rooms, setRooms] = useState<{ reservationId: string; room: string }[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [load] = useState(() => roomsInHouse);

  useEffect(() => {
    let open = true;
    load().then(
      (list) => open && setRooms(list),
      (error: Error) => {
        if (open) setFailure(error.message);
      },
    );
    return () => {
      open = false;
    };
  }, [load]);

  return (
    <Modal open onClose={onClose} title="New room order" footer={<Button onClick={onClose}>Cancel</Button>}>
      <div className="flex flex-col gap-3 py-2">
        <p role={failure ? 'alert' : undefined} className={`text-label ${failure ? 'text-danger-text' : 'text-ink-secondary'}`}>
          {failure ? `The rooms could not be loaded, so this is not a list of who is checked in. ${failure}` : rooms === null ? 'Loading the rooms…' : rooms.length ? 'Pick the room. The bill goes on that guest’s folio.' : 'No room can be charged now. The guest has to be checked in with a room assigned, and the booking must not be marked No Post.'}
        </p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rooms?.map((entry) => {
            const running = takeaways.find((order) => order.outletId === outletId && order.reservationId === entry.reservationId && order.room === `Room ${entry.room}` && order.lines.length > 0);
            return (
              <li key={`${entry.reservationId}:${entry.room}`}>
                <button
                  type="button"
                  onClick={() => onOpen(running?.id ?? startOrder('Room', outletId, entry))}
                  className="flex h-full min-h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-border p-3 text-label hover:border-primary"
                >
                  <span className="max-w-full break-words text-title font-semibold text-ink">Room {entry.room}</span>
                  {running && <Badge size="sm" tone="info">Order open</Badge>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}
