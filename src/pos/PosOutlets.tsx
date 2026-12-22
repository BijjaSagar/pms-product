import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { Named } from './posData';
import { Empty, PosPage } from './PosPage';
import { NameDialog, RemoveDialog } from './PosSetupDialogs';

/** The places that sell: each one with its tables and whether it is trading now. */
export function PosOutletsPage({ onTables }: { onTables: (outletId: string) => void }) {
  const { outlets, tables, takeaways, openShifts, loaded } = usePos();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Named | null>(null);
  const [removing, setRemoving] = useState<Named | null>(null);

  return (
    <PosPage
      icon={Lucide.Store}
      title="Outlets"
      subtitle="The restaurants, bars and cafes that sell at this property"
      action={
        <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setAdding(true)}>
          Add outlet
        </Button>
      }
    >
      {outlets.length === 0 &&
        (loaded ? (
          <Empty icon={Lucide.Store} title="No outlets yet" hint="Add the first one, then give it tables on the Tables page." />
        ) : (
          <p className="py-8 text-center text-label text-ink-muted">Loading the outlets…</p>
        ))}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {outlets.map((outlet) => {
          const own = tables.filter((table) => table.outletId === outlet.id);
          const running = [...own, ...takeaways.filter((order) => order.outletId === outlet.id)].filter((order) => order.lines.length > 0).length;
          const shift = openShifts.some((entry) => entry.outletId === outlet.id);
          const fixed = running ? 'It has open orders' : shift ? 'Close its shift first' : undefined;
          const locked = own.length ? 'Remove its tables first' : fixed;
          return (
            <li key={outlet.id} className="min-w-0">
              <Card className="flex h-full flex-col">
                <CardTitle
                  title={outlet.name}
                  icon={Lucide.Store}
                  badge={
                    <Badge size="sm" tone={shift ? 'success' : 'neutral'}>
                      {shift ? 'Shift open' : 'No open shift'}
                    </Badge>
                  }
                />
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {[
                    ['Tables', own.length],
                    ['Seats', own.reduce((sum, table) => sum + table.seats, 0)],
                    ['Open orders', running],
                  ].map(([label, value]) => (
                    <div key={label} className="flex min-w-0 flex-col-reverse rounded-xl bg-muted-surface/60 px-1 py-2.5">
                      <dt className="text-micro font-medium text-ink-secondary">{label}</dt>
                      <dd className="tnum text-disp2 font-bold text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <Button icon={<Lucide.Grid2x2 size={14} />} onClick={() => onTables(outlet.id)}>
                    {own.length ? 'View tables' : 'Set up tables'}
                  </Button>
                  <span className="flex gap-1.5">
                    <IconButton title={fixed ?? `Rename ${outlet.name}`} aria-label={`Rename ${outlet.name}`} disabled={Boolean(fixed)} className="disabled:opacity-40" onClick={() => setRenaming(outlet)}>
                      <Lucide.Pencil size={14} />
                    </IconButton>
                    <IconButton title={locked ?? `Remove ${outlet.name}`} aria-label={`Remove ${outlet.name}`} disabled={Boolean(locked)} className="disabled:opacity-40" onClick={() => setRemoving(outlet)}>
                      <Lucide.Trash2 size={14} />
                    </IconButton>
                  </span>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      {adding && <NameDialog list="outlets" what="Outlet" title="Add an outlet" label="Outlet name" placeholder="Rooftop Bar" onClose={() => setAdding(false)} />}
      {renaming && <NameDialog list="outlets" what="Outlet" title={`Rename ${renaming.name}`} label="Outlet name" placeholder="Rooftop Bar" entry={renaming} onClose={() => setRenaming(null)} />}
      {removing && <RemoveDialog list="outlets" entry={removing} what="outlet" onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
