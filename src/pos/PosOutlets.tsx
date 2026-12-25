import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card } from '../shared/components/ui/display';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { Named } from './posData';
import { PosPage } from './PosPage';
import { NameDialog, RemoveDialog } from './PosSetupDialogs';
import { EmptyNote, OpsEmpty } from '../shared/components/ui/ops';

/** The places that sell: each one with its tables and whether it is trading now. */
export function PosOutletsPage({ onTables }: { onTables: (outletId: string) => void }) {
  const { outlets, tables, takeaways, openShifts, loaded } = usePos();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Named | null>(null);
  const [removing, setRemoving] = useState<Named | null>(null);

  return (
    <PosPage
      title="Outlets"
      subtitle="The restaurants, bars and cafes that sell at this property"
      action={
        <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setAdding(true)}>
          Add outlet
        </Button>
      }
    >
      {outlets.length === 0 &&
        (loaded ? (
          <OpsEmpty icon={Lucide.Store} title="No outlets yet" hint="Add the first one, then give it tables on the Tables page" />
        ) : (
          <EmptyNote>Loading the outlets…</EmptyNote>
        ))}
      {outlets.length > 0 && (
        <Card>
          <ul className="pms-rows">
            {outlets.map((outlet) => {
              const own = tables.filter((table) => table.outletId === outlet.id);
              const running = [...own, ...takeaways.filter((order) => order.outletId === outlet.id)].filter((order) => order.lines.length > 0).length;
              const shift = openShifts.some((entry) => entry.outletId === outlet.id);
              const fixed = running ? 'It has open orders' : shift ? 'Close its shift first' : undefined;
              const locked = own.length ? 'Remove its tables first' : fixed;
              return (
                <li key={outlet.id} className="grid items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(12rem,2fr)_minmax(0,3fr)_auto]">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h2 className="min-w-0 truncate text-title font-semibold text-ink">{outlet.name}</h2>
                    <Badge tone={shift ? 'success' : 'neutral'}>
                      {shift ? 'Shift open' : 'No open shift'}
                    </Badge>
                  </div>
                  <dl className="grid grid-cols-3 gap-3">
                    {[
                      ['Tables', own.length],
                      ['Seats', own.reduce((sum, table) => sum + table.seats, 0)],
                      ['Open orders', running],
                    ].map(([label, value]) => (
                      <div key={label} className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <dt className="text-label text-ink-secondary">{label}</dt>
                        <dd className="tnum text-body font-semibold text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="flex items-center gap-2">
                    <Button icon={<Lucide.Grid2x2 size={16} />} onClick={() => onTables(outlet.id)}>
                      {own.length ? 'View tables' : 'Set up tables'}
                    </Button>
                    <IconButton title={fixed ?? `Rename ${outlet.name}`} aria-label={`Rename ${outlet.name}`} disabled={Boolean(fixed)} className="disabled:opacity-40" onClick={() => setRenaming(outlet)}>
                      <Lucide.Pencil size={16} />
                    </IconButton>
                    <IconButton title={locked ?? `Remove ${outlet.name}`} aria-label={`Remove ${outlet.name}`} disabled={Boolean(locked)} className="disabled:opacity-40" onClick={() => setRemoving(outlet)}>
                      <Lucide.Trash2 size={16} />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {adding && <NameDialog list="outlets" what="Outlet" title="Add an outlet" label="Outlet name" placeholder="Rooftop Bar" onClose={() => setAdding(false)} />}
      {renaming && <NameDialog list="outlets" what="Outlet" title={`Rename ${renaming.name}`} label="Outlet name" placeholder="Rooftop Bar" entry={renaming} onClose={() => setRenaming(null)} />}
      {removing && <RemoveDialog list="outlets" entry={removing} what="outlet" onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
