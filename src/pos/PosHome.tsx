import * as Lucide from 'lucide-react';
import { formatCurrency } from '../shared/utils/currency';
import { SummaryStrip, type SummaryItem } from '../shared/components/ui/SummaryStrip';
import { useAuth } from '../shared/features/auth/AuthContext';
import { posStockApi } from '../shared/services/posStockApi';
import { Button } from '../shared/components/ui/primitives';
import { Card, CardTitle } from '../shared/components/ui/display';
import { stateOf, levelAt } from './inventory/stockState';
import { qtyText } from './stockUnits';
import { useServer } from './useServer';
import type { PosView } from './posAccess';
import { usePos } from './posContext';
import { saleTotal } from './posData';
import { PosPage } from './PosPage';

/** What is running out, outlet by outlet, for those who keep the stock. */
function LowStock({ go }: { go?: (view: PosView) => void }) {
  const { me } = useAuth();
  const { outlets } = usePos();
  const propertyId = me?.activePropertyId ?? '';
  const { data: items } = useServer(`items:${propertyId}`, () => posStockApi.items(propertyId), 60_000);
  const low = outlets.flatMap((outlet) =>
    (items ?? []).filter((item) => item.active && ['short', 'out', 'low'].includes(stateOf(item, outlet.id))).map((item) => ({ outlet, item, qty: levelAt(item, outlet.id)!.qty })),
  );
  if (!low.length) return null;
  return (
    <Card>
      <CardTitle icon={Lucide.TriangleAlert} title="Low stock" subtitle={`${low.length} to buy or move`} action={go && <Button onClick={() => go('inventory')}>Open Inventory</Button>} />
      <ul className="grid grid-cols-1 gap-x-6 text-label sm:grid-cols-2">
        {low.slice(0, 12).map(({ outlet, item, qty }) => (
          <li key={`${outlet.id}-${item.id}`} className="flex justify-between gap-3 border-b border-divider py-2">
            <span className="min-w-0 truncate text-ink">
              {item.name} <span className="text-ink-muted">{outlet.name}</span>
            </span>
            <span className={`tnum whitespace-nowrap font-semibold ${qty > 0 ? 'text-warning-text' : 'text-danger-text'}`}>{qtyText(qty, item.unit)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Today at a glance, outlet by outlet (screen B1). Without `go` it is only a dashboard: nothing on it opens. */
export function PosHome({ go }: { go?: (view: PosView) => void }) {
  const { can } = useAuth();
  const { outlets, tables, sales, tickets, approvals } = usePos();
  const kept = sales.filter((sale) => !sale.refunded);
  const total = (list: typeof kept) => list.reduce((sum, sale) => sum + saleTotal(sale), 0);
  const stats: SummaryItem[] = [
    { label: 'Sales today', value: formatCurrency(total(kept)), hint: 'Refunds left out', icon: Lucide.IndianRupee, tone: 'success' },
    { label: 'Bills', value: String(kept.length), hint: 'Settled today', icon: Lucide.ReceiptText, tone: 'primary' },
    { label: 'Open tables', value: String(tables.filter((table) => table.lines.length > 0).length), hint: `of ${tables.length} tables`, icon: Lucide.Armchair, tone: 'info' },
    { label: 'Kitchen tickets', value: String(tickets.length), hint: 'On the board', icon: Lucide.ChefHat, tone: 'warning' },
    { label: 'Approvals', value: String(approvals.filter((entry) => entry.status === 'waiting').length), hint: 'Waiting', icon: Lucide.BadgeCheck, tone: 'danger' },
  ];

  return (
    <PosPage icon={Lucide.Store} title={go ? 'POS Home' : 'POS Dashboard'} subtitle="Today's sales by outlet">
      <SummaryStrip items={stats} label="Today" />
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {outlets.map((outlet) => {
          const mine = kept.filter((sale) => sale.outletId === outlet.id);
          const own = tables.filter((table) => table.outletId === outlet.id);
          const card = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="text-title font-bold tracking-tight text-ink">{outlet.name}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Lucide.Store size={17} aria-hidden="true" />
                </span>
              </span>
              <p className="tnum mt-2 text-disp2 font-bold text-ink">{formatCurrency(total(mine))}</p>
              <p className="text-label text-ink-secondary">
                {mine.length} bills · {own.filter((table) => table.lines.length > 0).length} of {own.length} tables busy
              </p>
            </>
          );
          return (
            <li key={outlet.id}>
              {go ? (
                <button type="button" onClick={() => go('terminal')} className="pms-card pms-card-hover pms-card-interactive w-full cursor-pointer p-5 text-left">
                  {card}
                </button>
              ) : (
                <div className="pms-card p-5">{card}</div>
              )}
            </li>
          );
        })}
      </ul>
      {can('pos.stock') && <LowStock go={go} />}
    </PosPage>
  );
}
