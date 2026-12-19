import * as Lucide from 'lucide-react';
import { formatCurrency } from '../shared/utils/currency';
import { SummaryStrip, type SummaryItem } from '../shared/components/ui/SummaryStrip';
import type { PosView } from './posAccess';
import { usePos } from './posContext';
import { saleTotal } from './posData';
import { PosPage } from './PosPage';

/** Today at a glance, outlet by outlet (screen B1). Without `go` it is only a dashboard: nothing on it opens. */
export function PosHome({ go }: { go?: (view: PosView) => void }) {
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
    </PosPage>
  );
}
