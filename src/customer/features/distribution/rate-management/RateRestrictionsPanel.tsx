import * as Lucide from 'lucide-react';
import type { CalendarDate } from './types';
import { OpsEmpty } from '../../../../shared/components/ui/ops';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

interface Props {
  dates: CalendarDate[];
  minStays: number[];
  maxStays: number[];
  closedToArrival: boolean[];
  closedToDeparture: boolean[];
  stopSell: boolean[];
}

export function RateRestrictionsPanel({ dates, minStays, maxStays, closedToArrival, closedToDeparture, stopSell }: Props) {
  const restrictions = dates.flatMap((date, index) => {
    const items = [];
    if (stopSell[index]) items.push({ id: `${date.iso}-stop`, label: 'Stop sell', detail: 'Room sales closed', tone: 'danger' as const, icon: Lucide.Ban });
    if (closedToArrival[index]) items.push({ id: `${date.iso}-cta`, label: 'Closed to arrival', detail: 'New arrivals blocked', tone: 'warning' as const, icon: Lucide.LogIn });
    if (closedToDeparture[index]) items.push({ id: `${date.iso}-ctd`, label: 'Closed to departure', detail: 'Departures blocked', tone: 'warning' as const, icon: Lucide.LogOut });
    if (minStays[index] > 1 || maxStays[index] < 14) items.push({ id: `${date.iso}-stay`, label: 'Stay length', detail: `${minStays[index]}–${maxStays[index]} nights`, tone: 'info' as const, icon: Lucide.Moon });
    return items.map((item) => ({ ...item, date }));
  });

  const counts = [
    { label: 'Stop sell', count: stopSell.filter(Boolean).length, icon: Lucide.Ban, tone: 'danger' },
    { label: 'Closed to arrival', count: closedToArrival.filter(Boolean).length, icon: Lucide.LogIn, tone: 'warning' },
    { label: 'Closed to departure', count: closedToDeparture.filter(Boolean).length, icon: Lucide.LogOut, tone: 'info' },
  ];

  return (
    <Card role="region" aria-label="Restrictions & availability">
      <CardTitle title="Restrictions & availability" subtitle="Review arrival, departure, stop-sell and stay-length rules in the selected date window" />

      <div className="grid gap-3 pb-(--card-pad) sm:grid-cols-3">
        {counts.map(({ label, count, icon: Icon, tone }) => (
          <div key={label} className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-control" style={{ color: `var(--color-${tone}-text)`, background: `var(--color-${tone}-bg)` }}><Icon size={16} /></span>
            <div><div className="tnum text-disp2 font-semibold text-ink">{count}</div><div className="text-label text-ink-secondary">{label} dates</div></div>
          </div>
        ))}
      </div>

      <div className="border-t border-hairline">
        <div className="flex items-center justify-between py-2">
          <h3 className="text-body font-semibold text-ink">Active rules in this window</h3>
          <span className="text-label text-ink-secondary">{restrictions.length} rules</span>
        </div>
        {restrictions.length ? (
          <ul className="pms-rows">
            {restrictions.map(({ id, date, label, detail, tone, icon: Icon }) => (
              <li key={id} className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-control" style={{ color: `var(--color-${tone}-text)`, background: `var(--color-${tone}-bg)` }}><Icon size={16} /></span>
                  <div className="min-w-0"><p className="truncate text-label font-medium text-ink">{label}</p><p className="mt-0.5 truncate text-label text-ink-secondary">{detail}</p></div>
                </div>
                <time dateTime={date.iso} className="flex-none text-label font-medium text-ink-secondary">{date.weekday}, {date.month} {date.day}</time>
              </li>
            ))}
          </ul>
        ) : (
          <OpsEmpty icon={Lucide.CalendarCheck} title="No restrictions scheduled" hint="All dates in the current window are open for standard stays" />
        )}
      </div>
    </Card>
  );
}
