import { useEffect, useState } from 'react';
import { Button } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { usePos } from './posContext';
import { minutesSince, waited, type TicketStatus } from './posData';
import { Card, CardTitle, Badge } from '../shared/components/ui/display';
import { EmptyNote, FilterChips } from '../shared/components/ui/ops';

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
  const { can } = useAuth();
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
    <div className="pms-page">
      <FilterChips label="Station" value={stationId} onChange={setStationId} options={[{ id: 'all', label: 'All stations' }, ...stations.map(({ id, name }) => ({ id, label: name }))]} />
      <div className="pms-fill grid grid-cols-1 gap-3 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const list = mine.filter((ticket) => ticket.status === column.status);
          return (
            <Card key={column.status}>
              <CardTitle title={column.title} badge={<Badge tone="neutral">{list.length}</Badge>} />
              <ul className="flex flex-col gap-2" aria-label={column.title}>
                {list.map((ticket) => {
                  const minutes = minutesSince(ticket.at);
                  return (
                    <li key={ticket.id} className="overflow-hidden rounded-control border border-border bg-surface">
                      <p className={`flex items-center justify-between gap-2 border-b px-3 py-1 text-title font-semibold ${ageTone(minutes)}`}>
                        {ticket.table} <span className="tnum text-label font-medium">{waited(minutes)}</span>
                      </p>
                      <div className="px-3 py-2">
                        <p className="text-label text-ink-secondary">{stations.find((station) => station.id === ticket.stationId)?.name}</p>
                        {ticket.note && <p className="mt-1 text-label font-medium text-warning-text">{ticket.note}</p>}
                        <ul className="mb-2 mt-1 flex flex-col gap-1 text-body text-ink">
                          {ticket.items.map((item, index) => (
                            <li key={`${item.name}-${index}`}>
                              <span className="tnum font-semibold">{item.qty} ×</span> {item.name}
                              {item.note && <span className="block text-label text-warning-text">{item.note}</span>}
                            </li>
                          ))}
                        </ul>
                        {can('kitchen.manage') && (
                          <Button variant="secondary" className="w-full" onClick={() => advance(ticket.id)}>
                            {column.action}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
                {list.length === 0 && <li><EmptyNote>Nothing here</EmptyNote></li>}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
