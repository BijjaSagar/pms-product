import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { formatCurrency } from '../../../shared/utils/currency';
import { Empty } from '../dashboard/dashboardParts';
import { usePos } from './posContext';
import { saleTotal } from './posData';
import { PosPage } from './PosPage';

export function PosApprovalsPage() {
  const { approvals, decide, tables, shift, sales, dayClosedAt, closeDay } = usePos();
  const waiting = approvals.filter((entry) => entry.status === 'waiting');
  const decided = approvals.filter((entry) => entry.status !== 'waiting').reverse();
  const openTables = tables.filter((table) => table.lines.length > 0).length;
  const checks = [
    { done: openTables === 0, label: openTables === 0 ? 'Every bill is settled' : `${openTables} tables still have a bill` },
    { done: !shift, label: shift ? 'A shift is still open' : 'No shift is open' },
    { done: waiting.length === 0, label: waiting.length ? `${waiting.length} requests are waiting` : 'No request is waiting' },
  ];
  const total = sales.filter((sale) => !sale.refunded).reduce((sum, sale) => sum + saleTotal(sale), 0);

  return (
    <PosPage icon={Lucide.BadgeCheck} title="Approvals & Day Close" subtitle="Voids, large discounts and refunds, then close the day">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle title="Waiting for you" icon={Lucide.BellRing} />
          {waiting.length === 0 ? (
            <div className="mt-3">
              <Empty icon={Lucide.BadgeCheck} title="Nothing to approve" hint="Requests from the floor and the cashier show here." />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-divider">
              {waiting.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-label">
                  <span>
                    <span className="block font-semibold text-ink">{entry.label}</span>
                    <span className="text-ink-secondary">Asked by {entry.by}</span>
                  </span>
                  <span className="flex gap-2">
                    <Button variant="success" onClick={() => decide(entry.id, true)}>
                      Approve
                    </Button>
                    <Button variant="secondary" onClick={() => decide(entry.id, false)}>
                      Refuse
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {decided.length > 0 && (
            <ul className="mt-3 border-t border-divider pt-2">
              {decided.slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex justify-between gap-2 py-1 text-label text-ink-secondary">
                  <span>{entry.label}</span>
                  <Badge size="sm" tone={entry.status === 'approved' ? 'success' : 'neutral'}>
                    {entry.status === 'approved' ? 'Approved' : 'Refused'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardTitle title="Close the day" icon={Lucide.MoonStar} />
          <ul className="mt-3 flex flex-col gap-2 text-label">
            {checks.map((check) => (
              <li key={check.label} className="flex items-center gap-2 text-ink">
                {check.done ? <Lucide.CircleCheck size={16} className="text-success-text" /> : <Lucide.CircleAlert size={16} className="text-warning-text" />}
                {check.label}
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-divider pt-3 text-title font-bold text-ink">
            <span>Sales today</span>
            <span className="tnum">{formatCurrency(total)}</span>
          </p>
          {dayClosedAt ? (
            <p role="status" className="mt-3 text-label font-bold text-success-text">
              Day closed at {dayClosedAt}. Opening a shift starts it again.
            </p>
          ) : (
            <Button variant="primary" className="mt-3 w-full" disabled={checks.some((check) => !check.done)} onClick={closeDay}>
              Close the day
            </Button>
          )}
        </Card>
      </div>
    </PosPage>
  );
}
