import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { FilterChip } from '../shared/components/ui/controls';
import { Badge } from '../shared/components/ui/display';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { PosTable } from './posData';
import { Empty, PosPage } from './PosPage';
import { RemoveDialog, TableDialog } from './PosSetupDialogs';
import { STATE_LABEL, STATE_STRIPE, STATE_TONE, stateOf } from './tableState';

/** The tables of each outlet. Orders are taken on the Terminal; here tables are set up. */
export function PosTablesPage({ outletId, onOutlets }: { outletId?: string; onOutlets: () => void }) {
  const { outlets, tables, loaded } = usePos();
  const [picked, setPicked] = useState(outletId ?? '');
  /** The outlet a new table is being added to. */
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [editing, setEditing] = useState<PosTable | null>(null);
  const [removing, setRemoving] = useState<PosTable | null>(null);
  // An outlet removed on another device falls back to all of them.
  const current = outlets.some((outlet) => outlet.id === picked) ? picked : '';
  const shown = outlets.filter((outlet) => !current || outlet.id === current);

  return (
    <PosPage
      icon={Lucide.Grid2x2}
      title="Tables"
      subtitle="The tables of each outlet and how many they seat"
      action={
        outlets.length > 0 && (
          <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setAddingTo(current || outlets[0]!.id)}>
            Add table
          </Button>
        )
      }
    >
      {outlets.length === 0 &&
        (loaded ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-full">
              <Empty icon={Lucide.Store} title="Add an outlet first" hint="Every table belongs to an outlet, such as a restaurant or a bar." />
            </div>
            <Button variant="primary" onClick={onOutlets}>
              Go to Outlets
            </Button>
          </div>
        ) : (
          <p className="py-8 text-center text-label text-ink-muted">Loading the tables…</p>
        ))}
      {outlets.length > 1 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Outlet">
          <FilterChip active={!current} onClick={() => setPicked('')}>
            All outlets
          </FilterChip>
          {outlets.map((outlet) => (
            <FilterChip key={outlet.id} active={current === outlet.id} onClick={() => setPicked(outlet.id)}>
              {outlet.name}
            </FilterChip>
          ))}
        </div>
      )}
      {shown.map((outlet) => {
        const own = tables.filter((table) => table.outletId === outlet.id);
        return (
          <section key={outlet.id} aria-label={outlet.name} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="min-w-0 truncate text-title font-bold text-ink">{outlet.name}</h2>
              <p className="tnum text-label text-ink-secondary">
                {own.length} {own.length === 1 ? 'table' : 'tables'} · {own.reduce((sum, table) => sum + table.seats, 0)} seats · {own.filter((table) => stateOf(table) === 'free' && !table.joinedTo).length} free
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
              {own.map((table) => {
                const main = own.find((other) => other.id === table.joinedTo);
                const state = stateOf(main ?? table);
                const merged = Boolean(main) || Boolean(table.joined?.length);
                const locked = state !== 'free' || merged;
                return (
                  <li key={table.id} className="pms-card relative flex min-w-0 flex-col gap-2 overflow-hidden p-3 pt-4">
                    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${STATE_STRIPE[state]}`} />
                    <div className="flex flex-wrap items-start justify-between gap-1">
                      <span className="min-w-0 max-w-full break-words text-disp2 font-bold leading-tight text-ink">{table.name}</span>
                      <span className="ml-auto flex flex-none gap-1">
                        <IconButton title={`Edit ${table.name}`} aria-label={`Edit ${table.name}`} onClick={() => setEditing(table)}>
                          <Lucide.Pencil size={14} />
                        </IconButton>
                        <IconButton
                          title={merged ? 'It is merged with another table' : locked ? 'It has an open order' : `Remove ${table.name}`}
                          aria-label={`Remove ${table.name}`}
                          disabled={locked}
                          className="disabled:opacity-40"
                          onClick={() => setRemoving(table)}
                        >
                          <Lucide.Trash2 size={14} />
                        </IconButton>
                      </span>
                    </div>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-label text-ink-secondary">
                        {table.seats} {table.seats === 1 ? 'seat' : 'seats'}
                        {main ? ` · with ${main.name}` : ''}
                      </span>
                      <Badge size="sm" tone={STATE_TONE[state]}>
                        {STATE_LABEL[state]}
                      </Badge>
                    </div>
                  </li>
                );
              })}
              <li className="min-w-0">
                <button
                  type="button"
                  aria-label={`Add a table to ${outlet.name}`}
                  onClick={() => setAddingTo(outlet.id)}
                  className="flex h-full min-h-[96px] w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-label font-semibold text-ink-secondary transition-colors hover:border-primary hover:text-primary"
                >
                  <Lucide.Plus size={18} aria-hidden="true" />
                  Add table
                </button>
              </li>
            </ul>
          </section>
        );
      })}
      {addingTo && <TableDialog outletId={addingTo} onClose={() => setAddingTo(null)} />}
      {editing && <TableDialog outletId={editing.outletId} table={editing} onClose={() => setEditing(null)} />}
      {removing && <RemoveDialog list="tables" entry={removing} what="table" onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
