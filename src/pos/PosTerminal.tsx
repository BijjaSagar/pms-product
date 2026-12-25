import { useState } from 'react';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Button } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { formatCurrency } from '../shared/utils/currency';
import { RoomDialog } from './PosRoomDialog';
import { usePos } from './posContext';
import { billOf, minutesSince, placeOf, seatsOf, waited } from './posData';
import { STATE_LABEL, STATE_TONE, stateOf } from './tableState';
import { EmptyNote, FilterChips } from '../shared/components/ui/ops';
import { useKept } from '../shared/navigation/address';

/** The floor: pick an outlet, then a table to open its order. */
export function PosTerminal({ onOpen }: { onOpen: (tableId: string) => void }) {
  const { can } = useAuth();
  const { outlets, tables, takeaways, loaded, startOrder } = usePos();
  const [pickingRoom, setPickingRoom] = useState(false);
  const [outletId, setOutletId] = useKept('outlet', outlets[0]?.id ?? '');
  const current = outlets.some((outlet) => outlet.id === outletId) ? outletId : (outlets[0]?.id ?? '');
  // Merged tables show once, as their main table.
  const own = tables.filter((entry) => entry.outletId === current && !entry.joinedTo);
  const away = takeaways.filter((entry) => entry.outletId === current && entry.lines.length > 0);
  return (
    <div className="pms-page">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips label="Outlet" value={current} onChange={setOutletId} options={outlets.map(({ id, name }) => ({ id, label: name }))} />
        <p className="text-label text-ink-secondary max-sm:w-full sm:ml-auto">
          Open orders {own.filter((entry) => entry.lines.length > 0).length + away.length} · Tables free {own.filter((entry) => entry.lines.length === 0).length}
        </p>
      </div>
      <div className="pms-fill grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardTitle title="Tables" subtitle="Pick one to open its order" />
          {own.length === 0 && (
            <EmptyNote>{loaded ? 'No tables yet. They are added in POS settings' : 'Loading the floor…'}</EmptyNote>
          )}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]">
            {own.map((entry) => {
              const state = stateOf(entry);
              return (
                <li key={entry.id}>
                  <Button variant="bare" onClick={() => onOpen(entry.id)} className="flex h-full min-h-20 w-full cursor-pointer rounded-control border border-hairline p-3 transition-colors hover:border-ink-disabled flex-col items-stretch justify-between gap-2 text-left">
                    <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="min-w-0 break-words text-disp2 font-semibold text-ink">{placeOf(entry)}</span>
                      <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
                    </span>
                    <span className="tnum flex min-w-0 flex-wrap items-center justify-between gap-x-2 text-label text-ink-secondary">
                      <span>
                        {seatsOf(entry)} seats
                        {state !== 'free' && entry.openedAt ? ` · ${waited(minutesSince(entry.openedAt))}` : ''}
                      </span>
                      {state !== 'free' && <span className="font-medium text-ink">{formatCurrency(billOf(entry.lines).total)}</span>}
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card>
          <CardTitle title="Delivery and room orders" />
          {can('pos.manage') && current && (
            <div className="mb-2 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => onOpen(startOrder('Delivery', current))}>
                New delivery
              </Button>
              <Button variant="secondary" onClick={() => setPickingRoom(true)}>
                New room order
              </Button>
            </div>
          )}
          {away.length === 0 ? (
            <EmptyNote>None open</EmptyNote>
          ) : (
            <ul className="-mx-2" aria-label="Delivery and room orders">
              {away.map((entry) => (
                <li key={entry.id}>
                  <Button variant="bare" onClick={() => onOpen(entry.id)} className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-control p-2 text-left text-body transition-colors hover:bg-page">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-semibold text-ink">{entry.name}</span>
                      {entry.customer && <span className="text-label text-ink-secondary"> · {entry.customer}</span>}
                    </span>
                    {entry.billAsked && <Badge tone="warning">Bill asked</Badge>}
                    <span className="tnum font-medium text-ink">{formatCurrency(billOf(entry.lines).total)}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {pickingRoom && <RoomDialog outletId={current} onOpen={onOpen} onClose={() => setPickingRoom(false)} />}
    </div>
  );
}
