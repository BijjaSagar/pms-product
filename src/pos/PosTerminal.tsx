import { useState } from 'react';
import { FilterChip } from '../shared/components/ui/controls';
import { Badge } from '../shared/components/ui/display';
import { Button } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { formatCurrency } from '../shared/utils/currency';
import { RoomDialog } from './PosRoomDialog';
import { usePos } from './posContext';
import { billOf, minutesSince, placeOf, seatsOf } from './posData';
import { STATE_LABEL, STATE_STRIPE, STATE_TONE, stateOf } from './tableState';

/** The floor: pick an outlet, then a table to open its order. */
export function PosTerminal({ onOpen }: { onOpen: (tableId: string) => void }) {
  const { can } = useAuth();
  const { outlets, tables, takeaways, loaded, startOrder } = usePos();
  const [pickingRoom, setPickingRoom] = useState(false);
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? '');
  const current = outlets.some((outlet) => outlet.id === outletId) ? outletId : (outlets[0]?.id ?? '');
  // Merged tables show once, as their main table.
  const own = tables.filter((entry) => entry.outletId === current && !entry.joinedTo);
  const away = takeaways.filter((entry) => entry.outletId === current && entry.lines.length > 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Outlet">
        {outlets.map((outlet) => (
          <FilterChip key={outlet.id} active={current === outlet.id} onClick={() => setOutletId(outlet.id)}>
            {outlet.name}
          </FilterChip>
        ))}
        <p className="ml-auto text-label font-semibold text-ink-secondary">
          Open orders {own.filter((entry) => entry.lines.length > 0).length + away.length} · Tables free {own.filter((entry) => entry.lines.length === 0).length}
        </p>
        {can('pos.manage') &&
          current && (
            <>
              <Button variant="secondary" onClick={() => onOpen(startOrder('Delivery', current))}>
                New delivery
              </Button>
              <Button variant="secondary" onClick={() => setPickingRoom(true)}>
                New room order
              </Button>
            </>
          )}
      </div>
      {own.length === 0 && (
        <p className="py-8 text-center text-label text-ink-muted">{loaded ? 'No tables yet. They are added in POS Settings.' : 'Loading the floor…'}</p>
      )}
      {away.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Delivery and room orders">
          {away.map((entry) => (
            <li key={entry.id}>
              <button type="button" onClick={() => onOpen(entry.id)} className="pms-card pms-card-hover pms-card-interactive flex cursor-pointer items-center gap-2 px-3 py-2 text-label">
                <span className="font-bold text-ink">{entry.name}</span>
                {entry.customer && <span className="text-ink-secondary">{entry.customer}</span>}
                <span className="tnum font-semibold text-ink-secondary">{formatCurrency(billOf(entry.lines).total)}</span>
                {entry.billAsked && <Badge size="sm" tone="warning">Bill asked</Badge>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {own.map((entry) => {
          const state = stateOf(entry);
          return (
            <li key={entry.id}>
              <button type="button" onClick={() => onOpen(entry.id)} className="pms-card pms-card-hover pms-card-interactive relative flex h-36 w-full cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden">
                <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${STATE_STRIPE[state]}`} />
                <span className="max-w-full break-words px-2 text-center text-disp2 font-bold leading-tight text-ink">{placeOf(entry)}</span>
                <span className="text-label text-ink-secondary">{seatsOf(entry)} seats</span>
                <Badge size="sm" tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
                {state !== 'free' && (
                  <span className="tnum text-micro font-semibold text-ink-secondary">
                    {formatCurrency(billOf(entry.lines).total)}
                    {entry.openedAt ? ` · ${minutesSince(entry.openedAt)} min` : ''}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {pickingRoom && <RoomDialog outletId={current} onOpen={onOpen} onClose={() => setPickingRoom(false)} />}
    </div>
  );
}
