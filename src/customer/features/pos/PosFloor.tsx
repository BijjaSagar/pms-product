import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { FilterChip } from '../../../shared/components/ui/controls';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import type { NavTarget } from '../../../shared/config/navigation';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';
import { usePos } from './posContext';
import { billOf, lineFor, type MenuItem, type OrderLine } from './posData';

/** The floor of each outlet; picking a table opens the menu and the running order. */
export function PosFloor({ go }: { go: (target: NavTarget) => void }) {
  const { me, can, canOpen } = useAuth();
  const { outlets, tables, menu, approvals, changeTable, send, voidOne, request } = usePos();
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? '');
  const [tableId, setTableId] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  const table = tables.find((entry) => entry.id === tableId);
  const canOrder = can('pos.manage');

  if (!table) {
    const current = outlets.some((outlet) => outlet.id === outletId) ? outletId : (outlets[0]?.id ?? '');
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Outlet">
          {outlets.map((outlet) => (
            <FilterChip key={outlet.id} active={current === outlet.id} onClick={() => setOutletId(outlet.id)}>
              {outlet.name}
            </FilterChip>
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {tables
            .filter((entry) => entry.outletId === current)
            .map((entry) => {
              const busy = entry.lines.length > 0;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => setTableId(entry.id)}
                    className={`flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 ${busy ? 'border-primary bg-primary/10' : 'border-border bg-surface hover:border-primary/50'}`}
                  >
                    <span className="text-disp2 font-bold text-ink">{entry.name}</span>
                    <span className="text-label text-ink-secondary">{entry.seats} seats</span>
                    <span className={`tnum text-label font-bold ${busy ? 'text-primary' : 'text-ink-muted'}`}>
                      {busy ? formatCurrency(billOf(entry.lines).subtotal) : 'Free'}
                    </span>
                    {entry.billAsked && <span className="text-micro font-bold text-warning-text">Bill asked</span>}
                  </button>
                </li>
              );
            })}
        </ul>
      </div>
    );
  }

  const categories = ['All', ...new Set(menu.map((item) => item.category))];
  const unsent = table.lines.some((line) => line.qty > line.sent);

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
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={() => setTableId(null)} icon={<Lucide.ArrowLeft size={14} />}>
          Tables
        </Button>
        <h2 className="text-title font-bold text-ink">Table {table.name}</h2>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Menu category">
            {categories.map((name) => (
              <FilterChip key={name} active={category === name} onClick={() => setCategory(name)}>
                {name}
              </FilterChip>
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {menu
              .filter((item) => category === 'All' || item.category === category)
              .map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={!canOrder || !item.available}
                    onClick={() => add(item)}
                    className="flex h-24 w-full cursor-pointer flex-col justify-between rounded-2xl border border-border bg-surface p-3 text-left hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="text-body font-bold text-ink">{item.name}</span>
                    <span className="tnum text-label text-ink-secondary">{item.available ? formatCurrency(item.price) : 'Sold out'}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>

        <aside className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4" aria-label="Order">
          <h3 className="text-body font-bold text-ink">Order</h3>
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
                      <span className="text-ink-secondary">
                        {waiting(line) ? 'Void waiting for approval' : line.qty > line.sent ? `${line.qty - line.sent} not sent` : 'With the kitchen'}
                      </span>
                    </span>
                    <span className="flex flex-none items-center gap-2">
                      <span className="tnum font-bold text-ink">{formatCurrency(line.price * line.qty)}</span>
                      {canOrder && (
                        <IconButton title={`Remove one ${line.name}`} aria-label={`Remove one ${line.name}`} disabled={waiting(line)} onClick={() => remove(line)}>
                          <Lucide.Minus size={14} />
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
          <p className="flex justify-between border-t border-border pt-3 text-title font-bold text-ink">
            <span>Order value</span>
            <span className="tnum">{formatCurrency(billOf(table.lines).subtotal)}</span>
          </p>
          <p className="text-micro text-ink-secondary">Tax is added on the bill.</p>
          {canOrder && (
            <>
              <Button variant="primary" disabled={!unsent} onClick={() => send(table)} icon={<Lucide.Send size={14} />}>
                Send to kitchen
              </Button>
              <Button
                variant="secondary"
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
          {canOpen('pos-billing') && (
            <Button variant="success" disabled={table.lines.length === 0 || unsent} onClick={() => go({ view: 'pos-billing', focusId: table.id })} icon={<Lucide.ReceiptText size={14} />}>
              Make the bill
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}
