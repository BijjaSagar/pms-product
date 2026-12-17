import { useState, type ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle } from '../../../shared/components/ui/display';
import { Button, IconButton, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { toast } from '../../../shared/utils/toast';
import { usePos } from './posContext';
import { newId, type Named } from './posData';
import { PosPage } from './PosPage';

/** One setup list: its entries with a remove button, and a row to add another. */
function SetupCard({
  title,
  icon,
  rows,
  extra,
  canAdd = true,
  onAdd,
  onRemove,
}: {
  title: string;
  icon: Lucide.LucideIcon;
  rows: (Named & { detail?: string; lockedBecause?: string })[];
  /** Further fields of the add row. */
  extra?: ReactNode;
  canAdd?: boolean;
  onAdd: (name: string) => void;
  onRemove: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const add = () => {
    const typed = name.trim();
    if (!typed || !canAdd) return;
    if (rows.some((row) => row.name.toLowerCase() === typed.toLowerCase())) {
      toast('That name is already used', { detail: typed, tone: 'danger' });
      return;
    }
    onAdd(typed);
    setName('');
  };

  return (
    <Card>
      <CardTitle title={title} icon={icon} />
      <ul className="mt-3 max-h-72 divide-y divide-divider overflow-y-auto">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-label">
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink">{row.name}</span>
              {row.detail && <span className="text-ink-secondary">{row.detail}</span>}
            </span>
            <IconButton
              title={row.lockedBecause ?? `Remove ${row.name}`}
              aria-label={`Remove ${row.name}`}
              disabled={Boolean(row.lockedBecause)}
              onClick={() => onRemove(row.id)}
            >
              <Lucide.Trash2 size={14} />
            </IconButton>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-wrap items-center gap-2 border-t border-divider pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextField aria-label={`New name for ${title}`} placeholder="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        {extra}
        <Button variant="secondary" type="submit" disabled={!name.trim() || !canAdd} icon={<Lucide.Plus size={14} />}>
          Add
        </Button>
      </form>
    </Card>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: Named[]; onChange: (id: string) => void }) {
  return (
    <SelectField aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </SelectField>
  );
}

export function PosSetupPage() {
  const { outlets, stations, printers, tables, menu, tickets, setList } = usePos();
  const [printerStation, setPrinterStation] = useState('');
  const [tableOutlet, setTableOutlet] = useState('');
  const [seats, setSeats] = useState('4');
  const stationId = stations.some((s) => s.id === printerStation) ? printerStation : (stations[0]?.id ?? '');
  const outletId = outlets.some((o) => o.id === tableOutlet) ? tableOutlet : (outlets[0]?.id ?? '');
  const nameOf = (list: Named[], id: string) => list.find((entry) => entry.id === id)?.name ?? '';

  return (
    <PosPage icon={Lucide.Wrench} title="POS Setup" subtitle="Outlets, stations, printers and tables. Items and prices are on the Menu screen.">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SetupCard
          title="Outlets"
          icon={Lucide.Store}
          rows={outlets.map((outlet) => {
            const count = tables.filter((table) => table.outletId === outlet.id).length;
            return { ...outlet, detail: `${count} tables`, lockedBecause: count ? 'Remove its tables first' : undefined };
          })}
          onAdd={(name) => setList('outlets', [...outlets, { id: newId(), name }])}
          onRemove={(id) => setList('outlets', outlets.filter((outlet) => outlet.id !== id))}
        />
        <SetupCard
          title="Stations"
          icon={Lucide.ChefHat}
          rows={stations.map((station) => {
            const used = menu.some((item) => item.stationId === station.id) || printers.some((p) => p.stationId === station.id) || tickets.some((t) => t.stationId === station.id);
            return { ...station, detail: `${menu.filter((item) => item.stationId === station.id).length} items`, lockedBecause: used ? 'Items, a printer or a ticket still use it' : undefined };
          })}
          onAdd={(name) => setList('stations', [...stations, { id: newId(), name }])}
          onRemove={(id) => setList('stations', stations.filter((station) => station.id !== id))}
        />
        <SetupCard
          title="Printers"
          icon={Lucide.Printer}
          rows={printers.map((printer) => ({ ...printer, detail: `Prints for ${nameOf(stations, printer.stationId)}` }))}
          canAdd={Boolean(stationId)}
          extra={<Choice label="Station of the printer" value={stationId} options={stations} onChange={setPrinterStation} />}
          onAdd={(name) => setList('printers', [...printers, { id: newId(), name, stationId }])}
          onRemove={(id) => setList('printers', printers.filter((printer) => printer.id !== id))}
        />
        <SetupCard
          title="Tables"
          icon={Lucide.Armchair}
          rows={tables.map((table) => ({
            ...table,
            detail: `${nameOf(outlets, table.outletId)} · ${table.seats} seats`,
            lockedBecause: table.lines.length ? 'It has an open order' : undefined,
          }))}
          canAdd={Boolean(outletId) && Number(seats) > 0}
          extra={
            <>
              <Choice label="Outlet of the table" value={outletId} options={outlets} onChange={setTableOutlet} />
              <TextField type="number" min={1} max={30} aria-label="Seats" value={seats} onChange={(e) => setSeats(e.target.value)} />
            </>
          }
          onAdd={(name) => setList('tables', [...tables, { id: newId(), name, outletId, seats: Number(seats), lines: [], billAsked: false, discount: 0 }])}
          onRemove={(id) => setList('tables', tables.filter((table) => table.id !== id))}
        />
      </div>
    </PosPage>
  );
}
