import { useState } from 'react';
import { FilterChip } from '../../../shared/components/ui/controls';
import { Button } from '../../../shared/components/ui/primitives';
import type { KitchenTicket, Named, TicketStatus } from './posData';

const COLUMNS: { status: TicketStatus; title: string; action: string }[] = [
  { status: 'new', title: 'New', action: 'Start cooking' },
  { status: 'preparing', title: 'Preparing', action: 'Mark ready' },
  { status: 'ready', title: 'Ready to serve', action: 'Served' },
];

export function PosKitchen({
  tickets,
  stations,
  canManage,
  onAdvance,
}: {
  tickets: KitchenTicket[];
  stations: Named[];
  canManage: boolean;
  onAdvance: (id: string) => void;
}) {
  const [stationId, setStationId] = useState('all');
  const mine = tickets.filter((ticket) => stationId === 'all' || ticket.stationId === stationId);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Station">
        {[{ id: 'all', name: 'All stations' }, ...stations].map((station) => (
          <FilterChip key={station.id} active={stationId === station.id} onClick={() => setStationId(station.id)}>
            {station.name}
          </FilterChip>
        ))}
      </div>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const list = mine.filter((ticket) => ticket.status === column.status);
          return (
            <section key={column.status} className="rounded-2xl border border-border bg-muted-surface p-3" aria-label={column.title}>
              <h2 className="flex justify-between text-body font-bold text-ink">
                {column.title} <span className="tnum text-ink-secondary">{list.length}</span>
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {list.map((ticket) => (
                  <li key={ticket.id} className="rounded-xl border border-border bg-surface p-3">
                    <p className="flex justify-between text-title font-bold text-ink">
                      {ticket.table} <span className="tnum text-label text-ink-secondary">{ticket.time}</span>
                    </p>
                    <p className="text-micro font-bold text-ink-muted">{stations.find((station) => station.id === ticket.stationId)?.name}</p>
                    <ul className="my-2 text-body text-ink">
                      {ticket.items.map((item, index) => (
                        <li key={`${item.name}-${index}`}>
                          <span className="tnum font-bold">{item.qty} ×</span> {item.name}
                          {item.note && <span className="block text-label text-warning-text">{item.note}</span>}
                        </li>
                      ))}
                    </ul>
                    {canManage && (
                      <Button variant="primary" className="w-full" onClick={() => onAdvance(ticket.id)}>
                        {column.action}
                      </Button>
                    )}
                  </li>
                ))}
                {list.length === 0 && <li className="py-4 text-center text-label text-ink-muted">Nothing here.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
