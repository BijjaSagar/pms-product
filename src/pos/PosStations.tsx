import { useState } from 'react';
import * as Lucide from 'lucide-react';
import type { PosSetupList } from '../shared/services/posApi';
import { Card, CardTitle } from '../shared/components/ui/display';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { Named } from './posData';
import { Empty, PosPage } from './PosPage';
import { NameDialog, RemoveDialog } from './PosSetupDialogs';

/** Where dishes are made: each station with the printers its tickets come out of. */
export function PosStationsPage() {
  const { stations, printers, menu, tickets, loaded } = usePos();
  const [adding, setAdding] = useState(false);
  const [printerFor, setPrinterFor] = useState<Named | null>(null);
  const [removing, setRemoving] = useState<{ list: PosSetupList; what: string; entry: Named } | null>(null);

  return (
    <PosPage
      icon={Lucide.CookingPot}
      title="Kitchen stations"
      subtitle="Where dishes are made, and the printers each station uses"
      action={
        <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setAdding(true)}>
          Add station
        </Button>
      }
    >
      {stations.length === 0 &&
        (loaded ? (
          <Empty icon={Lucide.CookingPot} title="No stations yet" hint="Add one, such as Main kitchen or Bar. Every menu item is sent to a station." />
        ) : (
          <p className="py-8 text-center text-label text-ink-secondary">Loading the stations…</p>
        ))}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stations.map((station) => {
          const items = menu.filter((item) => item.stationId === station.id).length;
          const own = printers.filter((printer) => printer.stationId === station.id);
          const locked = items
            ? 'Menu items still use it'
            : own.length
              ? 'Remove its printers first'
              : tickets.some((ticket) => ticket.stationId === station.id)
                ? 'It has tickets on the board'
                : undefined;
          return (
            <li key={station.id} className="min-w-0">
              <Card className="h-full">
                <CardTitle
                  title={station.name}
                  subtitle={`${items} menu ${items === 1 ? 'item' : 'items'}`}
                  icon={Lucide.CookingPot}
                  action={
                    <IconButton
                      title={locked ?? `Remove ${station.name}`}
                      aria-label={`Remove ${station.name}`}
                      disabled={Boolean(locked)}
                      className="disabled:opacity-40"
                      onClick={() => setRemoving({ list: 'stations', what: 'station', entry: station })}
                    >
                      <Lucide.Trash2 size={16} />
                    </IconButton>
                  }
                />
                {own.length === 0 && <p className="text-label text-ink-secondary">No printer. Tickets show on the Kitchen screen.</p>}
                <ul className="divide-y divide-divider">
                  {own.map((printer) => (
                    <li key={printer.id} className="flex items-center gap-2 py-2 text-label">
                      <Lucide.Printer size={16} aria-hidden="true" className="flex-none text-ink-secondary" />
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{printer.name}</span>
                      <IconButton
                        title={`Remove ${printer.name}`}
                        aria-label={`Remove ${printer.name}`}
                        onClick={() => setRemoving({ list: 'printers', what: 'printer', entry: printer })}
                      >
                        <Lucide.Trash2 size={16} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
                <Button className="mt-3" icon={<Lucide.Plus size={16} />} aria-label={`Add a printer to ${station.name}`} onClick={() => setPrinterFor(station)}>
                  Add printer
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
      {adding && <NameDialog list="stations" what="Station" title="Add a station" label="Station name" placeholder="Main kitchen" onClose={() => setAdding(false)} />}
      {printerFor && (
        <NameDialog list="printers" what="Printer" title={`Add a printer to ${printerFor.name}`} label="Printer name" placeholder="Kitchen printer" station={printerFor} onClose={() => setPrinterFor(null)} />
      )}
      {removing && <RemoveDialog {...removing} onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
