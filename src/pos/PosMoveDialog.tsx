import { useState } from 'react';
import { Modal } from '../shared/components/ui/overlays';
import { Button } from '../shared/components/ui/primitives';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { placeOf, seatsOf, titleOf, type PosTable } from './posData';
import { stateOf } from './tableState';

/** Seats the guests, with everything they ordered, at other tables: one, or several merged for a large party. */
export function MoveTableDialog({ table, onMoved, onClose }: { table: PosTable; onMoved: (tableId: string) => void; onClose: () => void }) {
  const { tables, moveTable } = usePos();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const merged = Boolean(table.joined?.length);
  const isOurs = (entry: PosTable) => entry.id === table.id || entry.joinedTo === table.id;
  const isFree = (entry: PosTable) => !entry.joinedTo && !entry.joined?.length && stateOf(entry) === 'free';
  // One of several merged tables can be kept, so the party's own are offered too.
  const offered = tables.filter((entry) => entry.outletId === table.outletId && (isOurs(entry) ? merged : isFree(entry)));
  const chosen = offered.filter((entry) => picked.includes(entry.id)).sort((a, b) => Number(b.id === table.id) - Number(a.id === table.id));
  const same = chosen.length === (table.joined?.length ?? 0) + 1 && chosen.every(isOurs);
  const names = chosen.map((entry) => entry.name).join(' + ');
  const seats = chosen.reduce((sum, entry) => sum + entry.seats, 0);

  const move = async () => {
    if (!chosen.length || same || busy) return;
    setBusy(true);
    const done = await moveTable(table.id, chosen.map((entry) => entry.id));
    setBusy(false);
    if (!done) return;
    toast('Table changed', { detail: `${placeOf(table)} → ${names}`, tone: 'success' });
    onClose();
    onMoved(chosen[0]!.id);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Move ${titleOf(table)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!chosen.length || same || busy} onClick={() => void move()}>
            Move
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 py-2">
        <p className="text-label text-ink-secondary">
          {offered.some((entry) => !isOurs(entry)) || merged
            ? 'Pick every table the guests will sit at. The whole order moves there, and the tables they leave become free.'
            : 'No other table is free in this outlet. To share a table that has guests, merge them instead.'}
        </p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {offered.map((entry) => {
            const on = picked.includes(entry.id);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={busy}
                  onClick={() => setPicked((all) => (on ? all.filter((id) => id !== entry.id) : [...all, entry.id]))}
                  className={`flex h-full w-full cursor-pointer flex-col items-center gap-1 rounded-lg border p-3 text-label ${on ? 'border-primary bg-primary/10' : 'border-border hover:border-primary'}`}
                >
                  <span className="max-w-full break-words text-title font-bold text-ink">{entry.name}</span>
                  <span className="text-ink-secondary">{entry.seats} seats</span>
                  {isOurs(entry) && <span className="font-semibold text-ink-secondary">Sitting here now</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {chosen.length > 0 && (
          <p className="text-label font-semibold text-ink">
            {same ? 'The guests are already at these tables.' : `${placeOf(table)} (${seatsOf(table)} seats) → ${names} (${seats} seats)`}
          </p>
        )}
      </div>
    </Modal>
  );
}
