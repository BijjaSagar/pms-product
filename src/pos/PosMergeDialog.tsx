import { useState } from 'react';
import { Badge } from '../shared/components/ui/display';
import { Modal } from '../shared/components/ui/overlays';
import { Button } from '../shared/components/ui/primitives';
import { formatCurrency } from '../shared/utils/currency';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { billOf, placeOf, seatsOf, titleOf, type PosTable } from './posData';
import { STATE_LABEL, STATE_TONE, stateOf } from './tableState';

/** Joins other tables of the outlet to this one for a large party, or takes them out again. */
export function MergeTablesDialog({ table, onClose }: { table: PosTable; onClose: () => void }) {
  const { tables, mergeTable, separateTable } = usePos();
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  const others = tables.filter((entry) => entry.outletId === table.outletId && entry.id !== table.id && !entry.joinedTo);
  const other = others.find((entry) => entry.id === picked);

  const run = async (work: () => Promise<boolean>, title: string, detail: string) => {
    if (busy) return;
    setBusy(true);
    const done = await work();
    setBusy(false);
    if (!done) return;
    toast(title, { detail, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Merge with ${titleOf(table)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!other || busy} onClick={() => other && void run(() => mergeTable(table.id, other.id), 'Tables merged', `${placeOf(table)} + ${placeOf(other)}`)}>
            Merge
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 py-2">
        {Boolean(table.joined?.length) && (
          <section aria-label="Merged now" className="flex flex-col gap-2">
            <h3 className="text-label font-semibold text-ink">Merged now</h3>
            <ul className="flex flex-col gap-2">
              {table.joined!.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-body text-ink">
                  <span className="min-w-0 break-words font-medium">{entry.name}</span>
                  <Button variant="secondary" disabled={busy} onClick={() => void run(() => separateTable(entry.id), 'Table separated', entry.name)}>
                    Separate
                  </Button>
                </li>
              ))}
            </ul>
            <p className="text-label text-ink-secondary">Everything ordered stays on {table.name}.</p>
          </section>
        )}
        <section aria-label="Tables to merge" className="flex flex-col gap-2">
          <p className="text-label text-ink-secondary">
            {others.length ? 'Pick a table to join. Both share one order and one bill until it is paid.' : 'There is no other table to merge in this outlet.'}
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {others.map((entry) => {
              const state = stateOf(entry);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-pressed={picked === entry.id}
                    disabled={busy}
                    onClick={() => setPicked(entry.id)}
                    className={`flex h-full w-full cursor-pointer flex-col items-center gap-1 rounded-lg border p-3 text-label ${picked === entry.id ? 'border-primary bg-primary/10' : 'border-border hover:border-primary'}`}
                  >
                    <span className="max-w-full break-words text-title font-semibold text-ink">{placeOf(entry)}</span>
                    <span className="text-ink-secondary">{seatsOf(entry)} seats</span>
                    <Badge size="sm" tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
                    {state !== 'free' && <span className="tnum text-ink-secondary">{formatCurrency(billOf(entry.lines, entry.discount).total)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {other && other.lines.length > 0 && (
            <p className="text-label text-ink">
              The order on {placeOf(other)} moves to {table.name}. The kitchen does not get it again.
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}
