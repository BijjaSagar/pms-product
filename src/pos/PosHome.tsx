import * as Lucide from 'lucide-react';
import { formatCurrency } from '../shared/utils/currency';
import { SummaryStrip, type SummaryItem } from '../shared/components/ui/SummaryStrip';
import type { PosView } from './posAccess';
import { usePos } from './posContext';
import { billOf, minutesSince, saleTotal, titleOf, waited } from './posData';
import { PosPage } from './PosPage';
import { Button } from '../shared/components/ui/primitives';
import { Card, CardTitle, TableContainer } from '../shared/components/ui/display';
import { EmptyNote } from '../shared/components/ui/ops';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../shared/components/ui/table';

/** Today at a glance, outlet by outlet (screen B1). Without `go` it is only a dashboard: nothing on it opens. */
export function PosHome({ go }: { go?: (view: PosView) => void }) {
  const { outlets, tables, takeaways, sales, tickets, approvals } = usePos();
  // Every order still open, the one that waits longest first. A merged table shows once, under its main table.
  const open = [...tables.filter((table) => !table.joinedTo), ...takeaways].filter((order) => order.lines.length > 0).sort((a, b) => (a.openedAt ?? Infinity) - (b.openedAt ?? Infinity));
  const kept = sales.filter((sale) => !sale.refunded);
  const total = (list: typeof kept) => list.reduce((sum, sale) => sum + saleTotal(sale), 0);
  const stats: SummaryItem[] = [
    { label: 'Sales today', value: formatCurrency(total(kept)), hint: 'Refunds left out', tone: 'success' },
    { label: 'Bills', value: String(kept.length), hint: 'Settled today', tone: 'primary' },
    { label: 'Open tables', value: String(tables.filter((table) => table.lines.length > 0).length), hint: `Of ${tables.length} tables`, tone: 'info' },
    { label: 'Kitchen tickets', value: String(tickets.length), hint: 'On the board', tone: 'warning' },
    { label: 'Approvals', value: String(approvals.filter((entry) => entry.status === 'waiting').length), hint: 'Waiting', tone: 'danger' },
  ];

  return (
    <PosPage title={go ? 'POS home' : 'POS dashboard'} subtitle="Today's sales by outlet">
      <SummaryStrip items={stats} label="Today" />
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
        {outlets.map((outlet) => {
          const mine = kept.filter((sale) => sale.outletId === outlet.id);
          const own = tables.filter((table) => table.outletId === outlet.id);
          const card = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="text-title font-semibold text-ink">{outlet.name}</span>
                <Lucide.Store size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              </span>
              <p className="tnum mt-1 text-disp2 font-semibold text-ink">{formatCurrency(total(mine))}</p>
              <p className="text-label text-ink-secondary">
                {mine.length} bills · {own.filter((table) => table.lines.length > 0).length} of {own.length} tables busy
              </p>
            </>
          );
          return (
            <li key={outlet.id}>
              {go ? (
                <Button variant="bare" onClick={() => go('terminal')} className="pms-card pms-pad pms-card-hover pms-card-interactive w-full cursor-pointer text-left">
                  {card}
                </Button>
              ) : (
                <Card>{card}</Card>
              )}
            </li>
          );
        })}
      </ul>
      <Card>
        <CardTitle title="Open orders" subtitle="Longest open first" action={go ? <Button variant="secondary" onClick={() => go('terminal')}>Open terminal</Button> : undefined} />
        {open.length === 0 ? (
          <EmptyNote>No order is open</EmptyNote>
        ) : (
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Order</TableHeaderCell>
                  <TableHeaderCell>Outlet</TableHeaderCell>
                  <TableHeaderCell>Taken by</TableHeaderCell>
                  <TableHeaderCell className="text-right">Items</TableHeaderCell>
                  <TableHeaderCell className="text-right">Open for</TableHeaderCell>
                  <TableHeaderCell className="text-right">Total</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {open.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium text-ink">{titleOf(order)}</TableCell>
                    <TableCell className="text-ink-secondary">{outlets.find((outlet) => outlet.id === order.outletId)?.name}</TableCell>
                    <TableCell className="text-ink-secondary">{order.waiter ?? '–'}</TableCell>
                    <TableCell className="tnum text-right text-ink-secondary">{order.lines.reduce((sum, line) => sum + line.qty, 0)}</TableCell>
                    <TableCell className="tnum text-right text-ink-secondary">{order.openedAt ? waited(minutesSince(order.openedAt)) : '–'}</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">{formatCurrency(billOf(order.lines, order.discount).total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </PosPage>
  );
}
