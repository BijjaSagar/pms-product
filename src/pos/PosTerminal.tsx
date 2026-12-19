import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { FilterChip } from '../shared/components/ui/controls';
import { Badge } from '../shared/components/ui/display';
import { Button, IconButton, TextField } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { formatCurrency } from '../shared/utils/currency';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { billOf, lineFor, minutesSince, type MenuItem, type OrderLine, type PosTable } from './posData';

type TableState = 'free' | 'busy' | 'bill';

const stateOf = (table: PosTable): TableState => (table.billAsked ? 'bill' : table.lines.length > 0 ? 'busy' : 'free');

/** The same colour for a table's state on every screen. */
const TONE = { free: 'success', busy: 'info', bill: 'warning' } as const;
const STRIPE: Record<TableState, string> = { free: 'bg-success-text', busy: 'bg-info-text', bill: 'bg-warning-text' };
const STATE_LABEL: Record<TableState, string> = { free: 'Free', busy: 'Occupied', bill: 'Bill asked' };

/** Floor view (T2) and order screen (T3), full width with no side menu. */
export function PosTerminal({ onBill }: { onBill: (tableId: string) => void }) {
  const { me, can } = useAuth();
  const { outlets, tables, menu, approvals, changeTable, send, voidOne, request } = usePos();
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? '');
  const [tableId, setTableId] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const table = tables.find((entry) => entry.id === tableId);
  const canOrder = can('pos.manage');

  if (!table) {
    const current = outlets.some((outlet) => outlet.id === outletId) ? outletId : (outlets[0]?.id ?? '');
    const own = tables.filter((entry) => entry.outletId === current);
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Outlet">
          {outlets.map((outlet) => (
            <FilterChip key={outlet.id} active={current === outlet.id} onClick={() => setOutletId(outlet.id)}>
              {outlet.name}
            </FilterChip>
          ))}
          <p className="ml-auto text-label font-semibold text-ink-secondary">
            Open orders {own.filter((entry) => entry.lines.length > 0).length} · Tables free {own.filter((entry) => entry.lines.length === 0).length}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {own.map((entry) => {
            const state = stateOf(entry);
            return (
              <li key={entry.id}>
                <button type="button" onClick={() => setTableId(entry.id)} className="pms-card pms-card-hover pms-card-interactive relative flex h-36 w-full cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden">
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${STRIPE[state]}`} />
                  <span className="text-disp2 font-bold text-ink">{entry.name}</span>
                  <span className="text-label text-ink-secondary">{entry.seats} seats</span>
                  <Badge size="sm" tone={TONE[state]}>{STATE_LABEL[state]}</Badge>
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
      </div>
    );
  }

  const categories = ['All', ...new Set(menu.map((item) => item.category))];
  const wanted = search.trim().toLowerCase();
  const items = menu.filter((item) => (category === 'All' || item.category === category) && item.name.toLowerCase().includes(wanted));
  const unsent = table.lines.some((line) => line.qty > line.sent);
  const bill = billOf(table.lines, table.discount);

  const add = (item: MenuItem) => {
    const same = table.lines.find((line) => line.itemId === item.id && line.note === '');
    const lines = same ? table.lines.map((line) => (line === same ? { ...line, qty: line.qty + 1 } : line)) : [...table.lines, lineFor(item, 1)];
    changeTable({ ...table, lines, billAsked: false });
  };
  const setNote = (key: string, note: string) => changeTable({ ...table, lines: table.lines.map((line) => (line.key === key ? { ...line, note } : line)) });
  const waiting = (line: OrderLine) => approvals.some((entry) => entry.status === 'waiting' && entry.kind === 'void' && entry.lineKey === line.key);
  // An item not yet sent simply comes off. A sent one is a void, which needs the permission or a manager.
  const remove = (line: OrderLine) => {
    if (line.qty > line.sent || can('pos.void')) voidOne(table.id, line.key);
    else request({ kind: 'void', tableId: table.id, lineKey: line.key }, `Void 1 × ${line.name} on ${table.name}`, me?.user.fullName ?? 'Staff');
  };

  return (
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[320px_1fr] xl:grid-cols-[360px_1fr]">
      <aside className="pms-card flex flex-col gap-3 p-4" aria-label="Order">
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setTableId(null)} icon={<Lucide.ArrowLeft size={14} />}>
            Floor
          </Button>
          <h2 className="text-title font-bold text-ink">Table {table.name}</h2>
          <span className="ml-auto">
            <Badge size="sm" tone={TONE[stateOf(table)]}>{STATE_LABEL[stateOf(table)]}</Badge>
          </span>
        </div>
        {table.lines.length === 0 ? (
          <p className="py-8 text-center text-label text-ink-secondary">{canOrder ? 'Tap a dish to add it.' : 'No order on this table.'}</p>
        ) : (
          <ul className="divide-y divide-divider">
            {table.lines.map((line) => (
              <li key={line.key} className="flex flex-col gap-1.5 py-2 text-label">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">
                      {line.qty} × {line.name}
                    </span>
                    <span className={line.qty > line.sent ? 'font-semibold text-warning-text' : 'text-ink-secondary'}>
                      {waiting(line) ? 'Void waiting for approval' : line.qty > line.sent ? `${line.qty - line.sent} not sent` : 'With the kitchen'}
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-2">
                    <span className="tnum font-bold text-ink">{formatCurrency(line.price * line.qty)}</span>
                    {canOrder && (
                      <IconButton className="!h-11 !w-11" title={`Remove one ${line.name}`} aria-label={`Remove one ${line.name}`} disabled={waiting(line)} onClick={() => remove(line)}>
                        <Lucide.Minus size={16} />
                      </IconButton>
                    )}
                  </span>
                </div>
                {canOrder && line.qty > line.sent ? (
                  <TextField aria-label={`Note for ${line.name}`} placeholder="Note for the kitchen" value={line.note} maxLength={60} onChange={(e) => setNote(line.key, e.target.value)} />
                ) : line.note ? (
                  <span className="text-ink-secondary">Note: {line.note}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <dl className="tnum flex flex-col gap-0.5 border-t border-border pt-2 text-label text-ink-secondary">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatCurrency(bill.subtotal)}</dd>
          </div>
          {bill.discount > 0 && (
            <div className="flex justify-between">
              <dt>Discount</dt>
              <dd>{formatCurrency(-bill.discount)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>GST</dt>
            <dd>{formatCurrency(bill.tax)}</dd>
          </div>
          <div className="flex justify-between text-title font-bold text-ink">
            <dt>Total</dt>
            <dd>{formatCurrency(bill.total)}</dd>
          </div>
        </dl>
        {canOrder && (
          <>
            <Button variant="primary" className="min-h-11" disabled={!unsent} onClick={() => send(table)} icon={<Lucide.Send size={14} />}>
              Send to kitchen
            </Button>
            <Button
              variant="secondary"
              className="min-h-11"
              disabled={table.lines.length === 0 || unsent || table.billAsked}
              onClick={() => {
                changeTable({ ...table, billAsked: true });
                toast('Bill asked', { detail: `Table ${table.name}`, tone: 'success' });
              }}
              icon={<Lucide.BellRing size={14} />}
            >
              {table.billAsked ? 'Bill asked' : 'Ask for the bill'}
            </Button>
          </>
        )}
        {can('pos.settle') && (
          <Button variant="success" className="min-h-11" disabled={table.lines.length === 0 || unsent} onClick={() => onBill(table.id)} icon={<Lucide.ReceiptText size={14} />}>
            Pay or charge to room
          </Button>
        )}
      </aside>

      <div className="flex min-w-0 flex-col gap-3">
        <TextField aria-label="Search item" placeholder="Search item" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Menu category">
          {categories.map((name) => (
            <FilterChip key={name} active={category === name} onClick={() => setCategory(name)}>
              {name}
            </FilterChip>
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={!canOrder || !item.available}
                onClick={() => add(item)}
                className="pms-card flex h-24 w-full cursor-pointer flex-col justify-between p-3 text-left transition-colors hover:border-primary disabled:cursor-not-allowed disabled:bg-muted-surface disabled:opacity-60"
              >
                <span className="text-body font-bold text-ink">{item.name}</span>
                <span className="tnum text-label font-semibold text-primary">{item.available ? formatCurrency(item.price) : 'Out of stock'}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
