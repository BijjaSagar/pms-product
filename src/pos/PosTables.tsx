import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { PosTable } from './posData';
import { PosPage } from './PosPage';
import { RemoveDialog, TableDialog } from './PosSetupDialogs';
import { STATE_LABEL, STATE_TONE, stateOf } from './tableState';
import { EmptyNote, FilterChips, OpsEmpty } from '../shared/components/ui/ops';
import { useKept } from '../shared/navigation/address';

/** The tables of each outlet. Orders are taken on the Terminal; here tables are set up. */
export function PosTablesPage({ outletId, onOutlets }: { outletId?: string; onOutlets: () => void }) {
  const { outlets, tables, loaded } = usePos();
  const [picked, setPicked] = useKept('outlet', outletId ?? '');
  /** The outlet a new table is being added to. */
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [editing, setEditing] = useState<PosTable | null>(null);
  const [removing, setRemoving] = useState<PosTable | null>(null);
  // An outlet removed on another device falls back to all of them.
  const current = outlets.some((outlet) => outlet.id === picked) ? picked : '';
  const shown = outlets.filter((outlet) => !current || outlet.id === current);

  return (
    <PosPage
      title="Tables"
      subtitle="The tables of each outlet and how many they seat"
      action={
        outlets.length > 0 && (
          <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setAddingTo(current || outlets[0]!.id)}>
            Add table
          </Button>
        )
      }
    >
      {outlets.length === 0 &&
        (loaded ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-full">
              <OpsEmpty icon={Lucide.Store} title="Add an outlet first" hint="Every table belongs to an outlet, such as a restaurant or a bar" />
            </div>
            <Button variant="primary" onClick={onOutlets}>
              Go to outlets
            </Button>
          </div>
        ) : (
          <EmptyNote>Loading the tables…</EmptyNote>
        ))}
      {outlets.length > 1 && (
        <FilterChips label="Outlet" value={current ?? ''} onChange={setPicked} options={[{ id: '', label: 'All outlets' }, ...outlets.map(({ id, name }) => ({ id, label: name }))]} />
      )}
      {shown.map((outlet) => {
        const own = tables.filter((table) => table.outletId === outlet.id);
        return (
          <Card key={outlet.id}>
            <CardTitle title={outlet.name} subtitle={`${own.length} ${own.length === 1 ? 'table' : 'tables'} · ${own.reduce((sum, table) => sum + table.seats, 0)} seats · ${own.filter((table) => stateOf(table) === 'free' && !table.joinedTo).length} free`} />
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8">
              {own.map((table) => {
                const main = own.find((other) => other.id === table.joinedTo);
                const state = stateOf(main ?? table);
                const merged = Boolean(main) || Boolean(table.joined?.length);
                const locked = state !== 'free' || merged;
                return (
                  <li key={table.id} className="flex min-w-0 flex-col gap-2 rounded-control border border-hairline p-2">
                    <div className="flex flex-wrap items-start justify-between gap-1">
                      <span className="min-w-0 max-w-full break-words text-disp2 font-semibold leading-tight text-ink">{table.name}</span>
                      <span className="ml-auto flex flex-none gap-1">
                        <IconButton title={`Edit ${table.name}`} aria-label={`Edit ${table.name}`} onClick={() => setEditing(table)}>
                          <Lucide.Pencil size={16} />
                        </IconButton>
                        <IconButton
                          title={merged ? 'It is merged with another table' : locked ? 'It has an open order' : `Remove ${table.name}`}
                          aria-label={`Remove ${table.name}`}
                          disabled={locked}
                          className="disabled:opacity-40"
                          onClick={() => setRemoving(table)}
                        >
                          <Lucide.Trash2 size={16} />
                        </IconButton>
                      </span>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                      <span className="text-label text-ink-secondary">
                        {table.seats} {table.seats === 1 ? 'seat' : 'seats'}
                        {main ? ` · with ${main.name}` : ''}
                      </span>
                      <Badge tone={STATE_TONE[state]}>
                        {STATE_LABEL[state]}
                      </Badge>
                    </div>
                  </li>
                );
              })}
              <li className="min-w-0">
                <Button variant="bare"
                  aria-label={`Add a table to ${outlet.name}`}
                  onClick={() => setAddingTo(outlet.id)}
                  className="flex h-full min-h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border text-label font-medium text-ink-secondary transition-colors hover:border-primary hover:text-primary"
                >
                  <Lucide.Plus size={16} aria-hidden="true" />
                  Add table
                </Button>
              </li>
            </ul>
          </Card>
        );
      })}
      {addingTo && <TableDialog outletId={addingTo} onClose={() => setAddingTo(null)} />}
      {editing && <TableDialog outletId={editing.outletId} table={editing} onClose={() => setEditing(null)} />}
      {removing && <RemoveDialog list="tables" entry={removing} what="table" onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
