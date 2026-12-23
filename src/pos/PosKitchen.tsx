import { useEffect, useState } from 'react';
import { FilterChip } from '../shared/components/ui/controls';
import { Button } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { usePos } from './posContext';
import { minutesSince, type TicketStatus } from './posData';
import { posSopApi } from '../shared/services/posSopApi';
import { SopDialog } from './sop/SopView';
import { useServer } from './useServer';

const COLUMNS: { status: TicketStatus; title: string; action: string }[] = [
  { status: 'new', title: 'New', action: 'Start' },
  { status: 'preparing', title: 'Preparing', action: 'Ready' },
  { status: 'ready', title: 'Ready', action: 'Served' },
];

/** Blue while new, amber after 10 minutes, red after 20 (guide, kitchen board). */
const ageTone = (minutes: number) =>
  minutes >= 20 ? 'border-danger-border bg-danger-bg text-danger-text' : minutes >= 10 ? 'border-warning-border bg-warning-bg text-warning-text' : 'border-info-border bg-info-bg text-info-text';

/** The kitchen board (K1): tickets by station. No prices and no payments. */
export function PosKitchenPage() {
  const { can, me } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  // The board works without the SOPs, so a failure to load them only leaves out their buttons.
  const { data: sops } = useServer(`sops:${propertyId}`, () => posSopApi.dishes(propertyId), 300_000);
  const [reading, setReading] = useState<{ itemId: string; name: string } | null>(null);
  const sop = sops?.find((entry) => entry.itemId === reading?.itemId);
  const { tickets, stations, advance } = usePos();
  const [stationId, setStationId] = useState('all');
  const [, tick] = useState(0);
  // Ticket ages and colours move on without anyone touching the screen.
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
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
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const list = mine.filter((ticket) => ticket.status === column.status);
          return (
            <section key={column.status} className="pms-card p-3" aria-label={column.title}>
              <h2 className="flex justify-between border-b border-divider pb-2 text-title font-bold tracking-tight text-ink">
                {column.title} <span className="tnum rounded-full bg-primary/10 px-2 text-label text-primary">{list.length}</span>
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {list.map((ticket) => {
                  const minutes = minutesSince(ticket.at);
                  return (
                    <li key={ticket.id} className="overflow-hidden rounded-xl border border-border bg-surface">
                      <p className={`flex justify-between border-b px-3 py-2 text-title font-bold ${ageTone(minutes)}`}>
                        {ticket.table} <span className="tnum text-label">{minutes} min</span>
                      </p>
                      <div className="p-3">
                        <p className="text-micro font-bold text-ink-muted">{stations.find((station) => station.id === ticket.stationId)?.name}</p>
                        {ticket.note && <p className="mt-1 text-label font-semibold text-warning-text">{ticket.note}</p>}
                        <ul className="my-2 text-body text-ink">
                          {ticket.items.map((item, index) => (
                            <li key={`${item.name}-${index}`}>
                              <span className="tnum font-bold">{item.qty} ×</span>{' '}
                              {sops?.some((entry) => entry.itemId === item.itemId) ? (
                                <button type="button" className="min-h-9 cursor-pointer text-left underline decoration-dotted underline-offset-4" aria-label={`How to make ${item.name}`} onClick={() => setReading(item)}>
                                  {item.name}
                                </button>
                              ) : (
                                item.name
                              )}
                              {item.note && <span className="block text-label text-warning-text">{item.note}</span>}
                            </li>
                          ))}
                        </ul>
                        {can('kitchen.manage') && (
                          <Button variant="primary" className="min-h-11 w-full" onClick={() => advance(ticket.id)}>
                            {column.action}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="py-4 text-center text-label text-ink-muted">Nothing here.</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {reading && sop && <SopDialog name={reading.name} sop={sop} onClose={() => setReading(null)} />}
    </div>
  );
}
