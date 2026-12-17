import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { TableContainer } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import type { NavTarget } from '../../../shared/config/navigation';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { formatCurrency } from '../../../shared/utils/currency';
import { todayIso } from '../../../shared/utils/date';
import { Empty, Panel } from '../dashboard/dashboardParts';
import { TABLE_CLASS, greeting, longDate } from '../dashboard/dashboardText';
import { usePos } from './posContext';
import { billOf, saleTotal, type TicketStatus } from './posData';

type Tab = 'all' | TicketStatus;

const STATUS: Record<TicketStatus, { label: string; icon: Lucide.LucideIcon; tone: string }> = {
  new: { label: 'New', icon: Lucide.BellRing, tone: 'bg-info-bg text-info-text border-info-border' },
  preparing: { label: 'Preparing', icon: Lucide.ChefHat, tone: 'bg-warning-bg text-warning-text border-warning-border' },
  ready: { label: 'Ready', icon: Lucide.CircleCheck, tone: 'bg-success-bg text-success-text border-success-border' },
};

const TH = 'whitespace-nowrap text-label font-semibold';

/** Laid out like the hotel dashboard: today's activity on the left, two tables on the right, recent records below. */
export function PosDashboard({ go }: { go: (target: NavTarget) => void }) {
  const { me, canOpen } = useAuth();
  const { tables, tickets, sales } = usePos();
  const [tab, setTab] = useState<Tab>('all');

  const firstName = me?.user.fullName?.trim().split(/\s+/)[0];
  const open = tables.filter((table) => table.lines.length > 0);
  const shown = tickets.filter((ticket) => tab === 'all' || ticket.status === tab);
  const countOf = (status: TicketStatus) => tickets.filter((ticket) => ticket.status === status).length;

  const sold = new Map<string, number>();
  for (const entry of sales.filter((sale) => !sale.refunded).flatMap((sale) => sale.items)) sold.set(entry.name, (sold.get(entry.name) ?? 0) + entry.qty);
  const top = [...sold].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const recent = [...sales].reverse().slice(0, 5);

  const toTables = () => go({ view: 'pos-tables' });

  return (
    <div className="pms-page text-label">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-warning-bg text-warning-text shadow-2xs">
          <Lucide.Sun size={26} />
        </div>
        <div>
          <h1 className="text-disp3 font-bold leading-tight tracking-tight text-ink">
            {greeting(new Date())}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-label text-ink-secondary">
            Here&apos;s what&apos;s happening at your restaurant today <span className="text-ink-muted">•</span> {longDate(todayIso())}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <div className="flex h-full flex-col justify-between rounded-2xl border border-border/80 bg-surface p-5 shadow-xs lg:col-span-6">
          <div>
            <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-divider pb-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-white shadow-xs shadow-primary/20">
                  <Lucide.Clock size={17} strokeWidth={2.4} />
                </div>
                <div>
                  <h2 className="text-title font-bold tracking-tight text-ink">Today&apos;s Orders</h2>
                  <p className="mt-0.5 text-label text-ink-muted">What the kitchen is working on</p>
                </div>
              </div>
              <Button variant="secondary" onClick={toTables} className="flex flex-none items-center gap-1">
                <span>Tables</span>
                <Lucide.ArrowRight size={13} />
              </Button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-muted-surface/80 p-1 sm:grid-cols-4">
              {(['all', 'new', 'preparing', 'ready'] as const).map((key) => (
                <Button
                  variant="secondary"
                  key={key}
                  onClick={() => setTab(key)}
                  aria-pressed={tab === key}
                  className={`min-w-0 cursor-pointer text-center text-label ${tab === key ? 'border border-border/50 bg-surface text-ink shadow-2xs' : 'text-ink-secondary hover:text-ink'}`}
                >
                  {key === 'all' ? `All (${tickets.length})` : `${STATUS[key].label} (${countOf(key)})`}
                </Button>
              ))}
            </div>

            {shown.length === 0 ? (
              <Empty icon={Lucide.ChefHat} title="No orders here" hint="Orders sent to the kitchen will show here." />
            ) : (
              <div className="flex flex-col">
                {shown.slice(0, 5).map((ticket, index, list) => {
                  const style = STATUS[ticket.status];
                  const isLast = index === list.length - 1;
                  return (
                    <div key={ticket.id} className="flex items-start gap-3">
                      <div className="flex flex-none flex-col items-center self-stretch">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-xl border shadow-2xs ${style.tone}`}>
                          <style.icon size={15} strokeWidth={2.2} />
                        </div>
                        {!isLast && <div className="my-1.5 w-[2px] flex-1 bg-border" />}
                      </div>
                      <div className={`min-w-0 flex-1 ${isLast ? 'pb-1' : 'pb-3.5'}`}>
                        <div className="rounded-xl border border-border/70 bg-surface p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <span className="rounded-md border border-border/60 bg-muted-surface px-1.5 py-px font-mono text-micro font-bold text-ink">{ticket.time}</span>
                              <span className="rounded-md bg-muted-surface/80 px-1.5 py-px text-micro font-semibold text-ink">Table {ticket.table}</span>
                              <span className={`rounded-full border px-1.5 py-px text-micro font-bold ${style.tone}`}>{style.label}</span>
                            </div>
                            {canOpen('pos-kitchen') && (
                              <Button variant="secondary" onClick={() => go({ view: 'pos-kitchen' })} className="flex flex-none items-center gap-1">
                                <span>View order</span>
                                <Lucide.ArrowRight size={12} />
                              </Button>
                            )}
                          </div>
                          <p className="mt-1.5 truncate text-label text-ink-secondary">{ticket.items.map((item) => `${item.qty} × ${item.name}`).join(', ')}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="mt-3 border-t border-divider pt-3.5 text-label font-medium text-ink-secondary">
            Showing {Math.min(shown.length, 5)} of {shown.length} orders
          </div>
        </div>

        <div className="flex h-full flex-col gap-5 lg:col-span-6">
          <Panel
            icon={Lucide.Armchair}
            gradient="from-success-text to-success-border shadow-success-text/20"
            title="Open Tables"
            count={`${open.length} of ${tables.length}`}
            subtitle="Tables with a bill still to settle"
            actionLabel="Tables"
            onAction={toTables}
            footer={`Showing ${Math.min(open.length, 5)} of ${open.length} open tables`}
          >
            {open.length === 0 ? (
              <Empty icon={Lucide.Armchair} title="Every table is free" hint="A table shows here once it has an order." />
            ) : (
              <TableContainer>
                <table className={TABLE_CLASS}>
                  <thead>
                    <tr>
                      <th className={TH}>Table</th>
                      <th className={TH}>Items</th>
                      <th className={`${TH} text-right`}>Bill</th>
                      <th className={`${TH} text-right`}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.slice(0, 5).map((table) => (
                      <tr key={table.id}>
                        <td className="whitespace-nowrap font-bold text-ink">{table.name}</td>
                        <td className="whitespace-nowrap text-ink-secondary">{table.lines.reduce((sum, line) => sum + line.qty, 0)}</td>
                        <td className="whitespace-nowrap text-right font-mono font-bold text-ink">{formatCurrency(billOf(table.lines, table.discount).total)}</td>
                        <td className="whitespace-nowrap text-right">
                          <Button variant="success" onClick={toTables}>
                            View bill
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableContainer>
            )}
          </Panel>

          <Panel
            icon={Lucide.Flame}
            gradient="from-warning-text to-warning-border shadow-warning-text/20"
            title="Top Selling Items"
            count={`${top.length} Items`}
            subtitle="Most ordered on today's settled bills"
            actionLabel="Menu"
            onAction={() => go({ view: 'pos-menu' })}
            footer={`${[...sold.values()].reduce((sum, qty) => sum + qty, 0)} dishes sold today`}
          >
            <TableContainer>
              <table className={TABLE_CLASS}>
                <thead>
                  <tr>
                    <th className={TH}>#</th>
                    <th className={TH}>Item</th>
                    <th className={`${TH} text-right`}>Sold</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map(([name, qty], index) => (
                    <tr key={name}>
                      <td className="text-ink-secondary">{index + 1}</td>
                      <td className="whitespace-nowrap font-semibold text-ink">{name}</td>
                      <td className="text-right font-mono font-bold text-ink">{qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          </Panel>
        </div>
      </div>

      <Panel
        icon={Lucide.ReceiptText}
        gradient="from-info-text to-dark-accent shadow-info-text/20"
        title="Recent Bills"
        count={`${recent.length} Latest`}
        subtitle="Most recently settled bills"
        actionLabel="View tables"
        onAction={toTables}
        footer={`Showing ${recent.length} recent bills`}
      >
        <TableContainer>
          <table className={TABLE_CLASS}>
            <thead>
              <tr>
                <th className={TH}>#</th>
                <th className={TH}>Table</th>
                <th className={TH}>Items</th>
                <th className={TH}>Paid by</th>
                <th className={`${TH} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((sale, index) => (
                <tr key={sale.id}>
                  <td className="text-ink-secondary">{index + 1}</td>
                  <td className="whitespace-nowrap font-bold text-ink">{sale.table}</td>
                  <td className="text-ink-secondary">{sale.items.map((item) => `${item.qty} × ${item.name}`).join(', ')}</td>
                  <td className="whitespace-nowrap text-ink">{sale.refunded ? 'Refunded' : sale.payments.map((p) => (p.method === 'Room' ? 'Room charge' : p.method)).join(' + ')}</td>
                  <td className="whitespace-nowrap text-right font-mono font-bold text-ink">{formatCurrency(saleTotal(sale))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableContainer>
      </Panel>
    </div>
  );
}
