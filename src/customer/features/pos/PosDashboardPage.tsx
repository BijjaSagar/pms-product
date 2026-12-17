import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, TableContainer } from '../../../shared/components/ui/display';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { formatCurrency } from '../../../shared/utils/currency';
import { todayIso } from '../../../shared/utils/date';
import { longDate } from '../dashboard/dashboardText';
import {
  BASE_HOURLY,
  BILL_REGISTER,
  CATEGORY_SUMMARY,
  DATE_RANGES,
  INITIAL_KOTS,
  LIVE_TABLES,
  OUTLETS,
  OUTLET_METRICS,
  TOP_ITEMS,
  exportBillsCsv,
  type BillStatus,
  type DateRangeId,
  type HourlyPoint,
  type KotStatus,
  type KotTicket,
  type OutletId,
  type PayMethod,
} from './posDashboardData';

type ChartMetric = 'revenue' | 'orders';
type BreakdownTab = 'payment' | 'channel';
type IntelTab = 'items' | 'categories' | 'kots';

const DONUT_VARS = [
  'var(--color-primary)',
  'var(--color-info-text)',
  'var(--color-success-text)',
  'var(--color-warning-text)',
] as const;

const DONUT_DOTS = ['bg-primary', 'bg-info-text', 'bg-success-text', 'bg-warning-text'] as const;

const KOT_STYLE: Record<KotStatus, { label: string; tone: 'info' | 'warning' | 'success'; next: string }> = {
  new: { label: 'New', tone: 'info', next: 'Start' },
  preparing: { label: 'Cooking', tone: 'warning', next: 'Ready' },
  ready: { label: 'Ready', tone: 'success', next: 'Serve' },
};

const TABLE_STATE_TONE: Record<'Dining' | 'Cooking' | 'Bill Printed', 'info' | 'warning' | 'success'> = {
  Dining: 'info',
  Cooking: 'warning',
  'Bill Printed': 'success',
};

const PAY_BADGE_TONE: Record<PayMethod, 'info' | 'success' | 'warning' | 'neutral'> = {
  UPI: 'info',
  Card: 'neutral',
  'Room Charge': 'warning',
  Cash: 'success',
};

function HourlyChart({ data, metric }: { data: HourlyPoint[]; metric: ChartMetric }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => (metric === 'revenue' ? d.revenue : d.orders)));
  const active = hovered !== null ? data[hovered] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-7 items-center justify-between text-micro text-ink-secondary">
        {active ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted-surface/70 px-2.5 py-1">
            <span className="font-mono font-bold text-ink">{active.hour}</span>
            <span>
              Sales: <strong className="tnum font-mono text-ink">{formatCurrency(active.revenue)}</strong>
            </span>
            <span>
              Orders: <strong className="tnum font-mono text-ink">{active.orders}</strong>
            </span>
            {active.orders > 0 && (
              <span>
                AOV: <strong className="tnum font-mono text-ink">{formatCurrency(active.revenue / active.orders)}</strong>
              </span>
            )}
          </div>
        ) : (
          <span className="text-ink-muted">Hover a time slot to inspect hourly revenue, orders, and average order value.</span>
        )}
        <span className="hidden font-mono text-ink-muted sm:inline">Peak: {metric === 'revenue' ? formatCurrency(max) : `${max} orders`}</span>
      </div>

      <div className="relative h-56 w-full select-none pt-2">
        {/* Horizontal reference gridlines */}
        <div className="pointer-events-none absolute inset-x-0 bottom-7 top-2 flex flex-col justify-between">
          {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
            <div key={tick} className="flex items-center gap-2">
              <span className="tnum w-11 text-right font-mono text-micro text-ink-muted">
                {metric === 'revenue'
                  ? tick === 0
                    ? '0'
                    : `${Math.round((max * tick) / 1000)}k`
                  : Math.round(max * tick)}
              </span>
              <div className="h-px flex-1 border-b border-dashed border-border/70" />
            </div>
          ))}
        </div>

        {/* Bars */}
        <div className="relative z-10 flex h-full items-end gap-1.5 pl-13 pb-7 sm:gap-2">
          {data.map((point, idx) => {
            const val = metric === 'revenue' ? point.revenue : point.orders;
            const pct = Math.max(val > 0 ? 4 : 0, Math.round((val / max) * 100));
            const isPeak = val === max && val > 0;
            const isHot = hovered === idx;
            return (
              <div
                key={point.hour}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                className="group flex h-full flex-1 cursor-pointer flex-col items-center justify-end"
              >
                <div className="relative flex h-full w-full items-end justify-center">
                  <div
                    className={`w-full max-w-[28px] rounded-t-md transition-all duration-200 ${
                      isHot
                        ? 'bg-primary opacity-100'
                        : isPeak
                          ? 'bg-primary/90'
                          : metric === 'revenue'
                            ? 'bg-primary/55 group-hover:bg-primary'
                            : 'bg-info-text/65 group-hover:bg-info-text'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className={`mt-2 font-mono text-micro ${isHot ? 'font-bold text-ink' : 'text-ink-muted'}`}>
                  {point.hour.slice(0, 2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DonutBreakdown({
  segments,
  centerLabel,
  centerValue,
}: {
  segments: { label: string; amount: number; count: number; pct: number }[];
  centerLabel: string;
  centerValue: string;
}) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const computed = segments.reduce<{ offset: number; items: Array<{ label: string; dash: number; offset: number; color: string }> }>(
    (acc, seg, idx) => {
      const dash = (seg.pct / 100) * circumference;
      acc.items.push({ label: seg.label, dash, offset: acc.offset, color: DONUT_VARS[idx % DONUT_VARS.length]! });
      acc.offset += dash;
      return acc;
    },
    { offset: 0, items: [] },
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
        <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="66" cy="66" r={radius} fill="none" stroke="var(--color-muted-surface)" strokeWidth="14" />
          {computed.items.map((arc) => (
            <circle
              key={arc.label}
              cx="66"
              cy="66"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth="14"
              strokeDasharray={`${Math.max(0, arc.dash - 2)} ${circumference}`}
              strokeDashoffset={-arc.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-micro font-medium text-ink-muted">{centerLabel}</span>
          <span className="tnum font-mono text-body font-bold text-ink">{centerValue}</span>
        </div>
      </div>

      <div className="divide-y divide-divider">
        {segments.map((seg, idx) => (
          <div key={seg.label} className="flex items-center justify-between gap-2 py-2 text-label">
            <div className="flex min-w-0 items-center gap-2">
              <span className={`h-2.5 w-2.5 flex-none rounded-full ${DONUT_DOTS[idx % DONUT_DOTS.length]}`} />
              <span className="truncate font-medium text-ink">{seg.label}</span>
              <span className="tnum text-micro text-ink-muted">({seg.count})</span>
            </div>
            <div className="flex flex-none items-center gap-2.5">
              <span className="tnum font-mono font-semibold text-ink">{formatCurrency(seg.amount)}</span>
              <span className="tnum w-9 text-right font-mono text-micro font-bold text-ink-secondary">{seg.pct}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PosDashboard() {
  const [rangeId, setRangeId] = useState<DateRangeId>('today');
  const [outlet, setOutlet] = useState<OutletId>('all');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('revenue');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('payment');
  const [intelTab, setIntelTab] = useState<IntelTab>('items');
  const [kots, setKots] = useState<KotTicket[]>(INITIAL_KOTS);
  const [billSearch, setBillSearch] = useState('');
  const [payFilter, setPayFilter] = useState<'all' | PayMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BillStatus>('all');

  const rangeMeta = DATE_RANGES.find((r) => r.id === rangeId) ?? DATE_RANGES[0]!;
  const scale = rangeMeta.scale;

  const hourlyData = useMemo(
    () =>
      BASE_HOURLY[outlet].map((pt) => ({
        hour: pt.hour,
        revenue: Math.round(pt.revenue * scale),
        orders: Math.max(pt.orders > 0 ? 1 : 0, Math.round(pt.orders * scale)),
      })),
    [outlet, scale],
  );

  const outletRows = useMemo(
    () =>
      OUTLET_METRICS.filter((row) => outlet === 'all' || row.id === outlet).map((row) => ({
        ...row,
        settledSales: Math.round(row.settledSales * scale),
        orders: Math.round(row.orders * scale),
        target: Math.round(row.target * scale),
      })),
    [outlet, scale],
  );

  const totalRevenue = useMemo(() => outletRows.reduce((sum, r) => sum + r.settledSales, 0), [outletRows]);
  const totalOrders = useMemo(() => outletRows.reduce((sum, r) => sum + r.orders, 0), [outletRows]);
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const openTablesCount = outletRows.reduce((sum, r) => sum + r.openTables, 0);
  const totalTablesCount = outletRows.reduce((sum, r) => sum + r.totalTables, 0);
  const runningValue = outletRows.reduce((sum, r) => sum + r.runningValue, 0);
  const estimatedTax = Math.round(totalRevenue * 0.068);
  const discountsTotal = Math.round(totalRevenue * 0.024);
  const voidCount = Math.max(1, Math.round(2 * scale));

  const paymentSegments = useMemo(() => {
    const weights: { label: PayMethod; pct: number }[] = [
      { label: 'UPI', pct: 38 },
      { label: 'Card', pct: 27 },
      { label: 'Room Charge', pct: 23 },
      { label: 'Cash', pct: 12 },
    ];
    return weights.map((w) => ({
      label: w.label,
      pct: w.pct,
      amount: Math.round((totalRevenue * w.pct) / 100),
      count: Math.max(1, Math.round((totalOrders * w.pct) / 100)),
    }));
  }, [totalRevenue, totalOrders]);

  const channelSegments = useMemo(() => {
    const weights = [
      { label: 'Dine-in', pct: 58 },
      { label: 'Bar', pct: 20 },
      { label: 'Room Service', pct: 14 },
      { label: 'Takeaway', pct: 8 },
    ];
    return weights.map((w) => ({
      label: w.label,
      pct: w.pct,
      amount: Math.round((totalRevenue * w.pct) / 100),
      count: Math.max(1, Math.round((totalOrders * w.pct) / 100)),
    }));
  }, [totalRevenue, totalOrders]);

  const liveTables = useMemo(
    () => LIVE_TABLES.filter((t) => outlet === 'all' || t.outletId === outlet),
    [outlet],
  );

  const topItems = useMemo(
    () =>
      TOP_ITEMS.filter((item) => outlet === 'all' || item.outletId === outlet).map((item) => ({
        ...item,
        qty: Math.round(item.qty * scale),
        revenue: Math.round(item.revenue * scale),
      })),
    [outlet, scale],
  );

  const categories = useMemo(
    () =>
      CATEGORY_SUMMARY.filter((cat) => outlet === 'all' || cat.outletId === outlet).map((cat) => ({
        ...cat,
        itemsSold: Math.round(cat.itemsSold * scale),
        netSales: Math.round(cat.netSales * scale),
        tax: Math.round(cat.tax * scale),
      })),
    [outlet, scale],
  );

  const filteredKots = useMemo(
    () => kots.filter((k) => outlet === 'all' || k.outletId === outlet),
    [kots, outlet],
  );

  const filteredBills = useMemo(() => {
    const q = billSearch.trim().toLowerCase();
    return BILL_REGISTER.filter((bill) => {
      if (outlet !== 'all' && bill.outletId !== outlet) return false;
      if (payFilter !== 'all' && bill.payment !== payFilter) return false;
      if (statusFilter !== 'all' && bill.status !== statusFilter) return false;
      if (!q) return true;
      return (
        bill.billNo.toLowerCase().includes(q) ||
        bill.tableOrRoom.toLowerCase().includes(q) ||
        bill.itemsSummary.toLowerCase().includes(q) ||
        bill.outletName.toLowerCase().includes(q)
      );
    });
  }, [outlet, payFilter, statusFilter, billSearch]);

  const advanceKot = (id: string) => {
    setKots((prev) =>
      prev.flatMap((ticket) => {
        if (ticket.id !== id) return [ticket];
        if (ticket.status === 'ready') return [];
        return [{ ...ticket, status: ticket.status === 'new' ? 'preparing' : 'ready' }];
      }),
    );
  };

  const kpiCards = [
    {
      label: 'Net Sales',
      value: formatCurrency(totalRevenue),
      delta: '+12.4%',
      positive: true,
      foot: `Tax collected ${formatCurrency(estimatedTax)}`,
      icon: Lucide.IndianRupee,
      iconTone: 'bg-primary/10 text-primary',
    },
    {
      label: 'Total Orders',
      value: totalOrders.toLocaleString('en-IN'),
      delta: '+8.1%',
      positive: true,
      foot: `${Math.round(totalOrders * 0.58)} dine-in · ${Math.round(totalOrders * 0.14)} room svc`,
      icon: Lucide.ReceiptText,
      iconTone: 'bg-info-bg text-info-text',
    },
    {
      label: 'Avg Order Value',
      value: formatCurrency(avgOrderValue),
      delta: '+3.9%',
      positive: true,
      foot: `~${Math.round(totalOrders * 2.1)} covers served`,
      icon: Lucide.TrendingUp,
      iconTone: 'bg-success-bg text-success-text',
    },
    {
      label: 'Running Tables',
      value: `${openTablesCount} / ${totalTablesCount}`,
      delta: `${Math.round((openTablesCount / Math.max(1, totalTablesCount)) * 100)}% occ`,
      positive: true,
      foot: `${formatCurrency(runningValue)} unsettled checks`,
      icon: Lucide.Armchair,
      iconTone: 'bg-warning-bg text-warning-text',
    },
    {
      label: 'Discounts & Voids',
      value: formatCurrency(discountsTotal),
      delta: `${voidCount} voids`,
      positive: false,
      foot: `2.4% of gross revenue`,
      icon: Lucide.Percent,
      iconTone: 'bg-danger-bg text-danger-text',
    },
  ];

  return (
    <div className="pms-page text-label">
      {/* Zoho / Petpooja Top Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-2xs">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-primary text-white">
            <Lucide.Store size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-title font-bold tracking-tight text-ink">POS Overview</h1>
              <Badge size="sm" tone="success" dot>
                Live
              </Badge>
            </div>
            <p className="truncate text-micro text-ink-muted">
              {OUTLETS.find((o) => o.id === outlet)?.label} · {longDate(todayIso())}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Date Range */}
          <div className="flex items-center rounded-lg border border-border bg-muted-surface/70 p-0.5" role="group" aria-label="Date range">
            {DATE_RANGES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRangeId(item.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-micro font-semibold transition-colors ${
                  rangeId === item.id ? 'bg-surface text-ink shadow-2xs' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Outlet Selector */}
          <div className="w-40">
            <SelectField aria-label="Select outlet" value={outlet} onChange={(e) => setOutlet(e.target.value as OutletId)}>
              {OUTLETS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </SelectField>
          </div>

          <Button variant="secondary" icon={<Lucide.Download size={14} />} onClick={() => exportBillsCsv(filteredBills)}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* 5-Card Executive KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpiCards.map((card) => (
          <section
            key={card.label}
            className="flex flex-col justify-between rounded-xl border border-border bg-surface p-4 shadow-2xs transition-colors hover:border-primary/40"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-micro font-semibold uppercase tracking-wider text-ink-muted">{card.label}</span>
              <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-lg ${card.iconTone}`}>
                <card.icon size={15} />
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="tnum font-mono text-disp2 font-bold tracking-tight text-ink">{card.value}</span>
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-micro font-semibold ${
                  card.positive ? 'bg-success-bg text-success-text' : 'bg-danger-bg text-danger-text'
                }`}
              >
                {card.delta}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-divider pt-2 text-micro text-ink-secondary">
              <span className="truncate">{card.foot}</span>
              <span className="flex-none text-ink-muted">{rangeMeta.compareLabel}</span>
            </div>
          </section>
        ))}
      </div>

      {/* Primary Analytics Row: Hourly Chart (8 cols) + Donut Breakdown (4 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="flex flex-col rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <div>
              <h2 className="text-body font-bold text-ink">Hourly Sales &amp; Order Trend</h2>
              <p className="text-micro text-ink-muted">Intraday revenue distribution across service hours</p>
            </div>
            <div className="flex items-center rounded-lg border border-border bg-muted-surface/70 p-0.5">
              {(['revenue', 'orders'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setChartMetric(mode)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-micro font-semibold capitalize transition-colors ${
                    chartMetric === mode ? 'bg-surface text-ink shadow-2xs' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <HourlyChart data={hourlyData} metric={chartMetric} />
        </section>

        <section className="flex flex-col rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5 lg:col-span-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <div>
              <h2 className="text-body font-bold text-ink">Sales Split</h2>
              <p className="text-micro text-ink-muted">By tender or order channel</p>
            </div>
            <div className="flex items-center rounded-lg border border-border bg-muted-surface/70 p-0.5">
              {(
                [
                  { id: 'payment', label: 'Payment' },
                  { id: 'channel', label: 'Channel' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBreakdownTab(t.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-micro font-semibold transition-colors ${
                    breakdownTab === t.id ? 'bg-surface text-ink shadow-2xs' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <DonutBreakdown
            segments={breakdownTab === 'payment' ? paymentSegments : channelSegments}
            centerLabel={breakdownTab === 'payment' ? 'Total Settled' : `${totalOrders} Orders`}
            centerValue={formatCurrency(totalRevenue)}
          />
        </section>
      </div>

      {/* Operational Intelligence Row: Outlet & Floor Status (5 cols) + Menu/Category/KOT Tabs (7 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Outlet Performance */}
          <section className="rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5">
            <div className="mb-3 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h2 className="text-body font-bold text-ink">Outlet Performance</h2>
                <p className="text-micro text-ink-muted">Target achievement and live floor load</p>
              </div>
              <span className="text-micro font-semibold text-ink-muted">{outletRows.length} active</span>
            </div>
            <div className="flex flex-col gap-3.5">
              {outletRows.map((row) => {
                const pct = Math.min(100, Math.round((row.settledSales / Math.max(1, row.target)) * 100));
                return (
                  <div key={row.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-label">
                      <span className="font-semibold text-ink">{row.name}</span>
                      <span className="tnum font-mono font-bold text-ink">
                        {formatCurrency(row.settledSales)}{' '}
                        <span className="font-normal text-ink-muted">/ {formatCurrency(row.target)}</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted-surface">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-micro text-ink-secondary">
                      <span>
                        {row.orders} orders · {row.openTables}/{row.totalTables} tables busy
                      </span>
                      <span className="tnum font-mono font-semibold text-ink">{pct}% of target</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live Floor Snapshot */}
          <section className="rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5">
            <div className="mb-3 flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h2 className="text-body font-bold text-ink">Live Running Checks</h2>
                <p className="text-micro text-ink-muted">Currently occupied tables and rooms</p>
              </div>
              <Badge size="sm" tone="warning">
                {formatCurrency(runningValue)} open
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {liveTables.map((tbl) => (
                <div key={tbl.id} className="flex flex-col justify-between rounded-lg border border-border bg-page/50 p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-label font-bold text-ink">{tbl.name}</span>
                    <span className="font-mono text-micro text-ink-muted">{tbl.duration}</span>
                  </div>
                  <p className="mt-1 tnum font-mono text-body font-bold text-ink">{formatCurrency(tbl.amount)}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-micro text-ink-muted">{tbl.covers} pax</span>
                    <Badge size="sm" tone={TABLE_STATE_TONE[tbl.state]}>
                      {tbl.state}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Tabbed Menu / Category / Live KOT Table */}
        <section className="flex flex-col rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
            <div>
              <h2 className="text-body font-bold text-ink">Menu &amp; Kitchen Intelligence</h2>
              <p className="text-micro text-ink-muted">Item velocity, category contribution, and live KOT queue</p>
            </div>
            <div className="flex items-center rounded-lg border border-border bg-muted-surface/70 p-0.5">
              {(
                [
                  { id: 'items', label: 'Top Items' },
                  { id: 'categories', label: 'Categories' },
                  { id: 'kots', label: `Live KOTs (${filteredKots.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setIntelTab(tab.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-micro font-semibold transition-colors ${
                    intelTab === tab.id ? 'bg-surface text-ink shadow-2xs' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {intelTab === 'items' && (
            <TableContainer>
              <table className="pms-table min-w-[520px]">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Revenue</th>
                    <th className="w-28">Mix</th>
                    <th className="text-right">Trend</th>
                  </tr>
                </thead>
                <tbody>
                  {topItems.map((item) => (
                    <tr key={item.code}>
                      <td className="whitespace-nowrap">
                        <span className="block font-semibold text-ink">{item.name}</span>
                        <span className="font-mono text-micro text-ink-muted">{item.code}</span>
                      </td>
                      <td className="whitespace-nowrap text-ink-secondary">{item.category}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono font-semibold text-ink">{item.qty}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono font-bold text-ink">{formatCurrency(item.revenue)}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted-surface">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, item.sharePct * 3)}%` }} />
                          </div>
                          <span className="tnum w-7 text-right font-mono text-micro text-ink-muted">{item.sharePct}%</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <span
                          className={`font-mono text-micro font-semibold ${
                            item.deltaPct >= 0 ? 'text-success-text' : 'text-danger-text'
                          }`}
                        >
                          {item.deltaPct >= 0 ? '+' : ''}
                          {item.deltaPct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}

          {intelTab === 'categories' && (
            <TableContainer>
              <table className="pms-table min-w-[500px]">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th className="text-right">Units</th>
                    <th className="text-right">Net Sales</th>
                    <th className="text-right">Tax</th>
                    <th className="text-right">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.category}>
                      <td className="whitespace-nowrap font-semibold text-ink">{cat.category}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono text-ink-secondary">{cat.itemsSold}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono font-bold text-ink">{formatCurrency(cat.netSales)}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono text-ink-secondary">{formatCurrency(cat.tax)}</td>
                      <td className="tnum whitespace-nowrap text-right font-mono font-semibold text-primary">{cat.sharePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}

          {intelTab === 'kots' && (
            <div className="flex flex-col gap-2.5">
              {filteredKots.length === 0 ? (
                <p className="py-10 text-center text-label text-ink-muted">All kitchen tickets have been served.</p>
              ) : (
                filteredKots.map((kot) => {
                  const style = KOT_STYLE[kot.status];
                  return (
                    <div
                      key={kot.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-page/40 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-label font-bold text-ink">{kot.kotNo}</span>
                          <span className="rounded bg-muted-surface px-1.5 py-0.5 font-mono text-micro font-semibold text-ink">
                            {kot.table}
                          </span>
                          <span className="text-micro text-ink-muted">{kot.station}</span>
                          <Badge size="sm" tone={style.tone} dot>
                            {style.label}
                          </Badge>
                          <span className="font-mono text-micro text-ink-muted">{kot.elapsed} ago</span>
                        </div>
                        <p className="mt-1 truncate text-label text-ink-secondary">{kot.items}</p>
                        {kot.note && (
                          <span className="mt-1 inline-block rounded bg-warning-bg px-1.5 py-0.5 text-micro font-medium text-warning-text">
                            Note: {kot.note}
                          </span>
                        )}
                      </div>
                      <Button variant="secondary" onClick={() => advanceKot(kot.id)}>
                        {style.next}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom: Searchable Bill Register (Zoho Books / Petpooja Ledger Style) */}
      <section className="rounded-xl border border-border bg-surface p-4 shadow-2xs sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
          <div>
            <h2 className="text-body font-bold text-ink">Recent Bill Register</h2>
            <p className="text-micro text-ink-muted">Settled and refunded POS invoices</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <TextField
                aria-label="Search bills"
                placeholder="Search bill #, table, item…"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
              />
            </div>
            <div className="w-36">
              <SelectField aria-label="Filter by payment" value={payFilter} onChange={(e) => setPayFilter(e.target.value as 'all' | PayMethod)}>
                <option value="all">All payments</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Room Charge">Room Charge</option>
                <option value="Cash">Cash</option>
              </SelectField>
            </div>
            <div className="w-32">
              <SelectField aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | BillStatus)}>
                <option value="all">All statuses</option>
                <option value="Settled">Settled</option>
                <option value="Refunded">Refunded</option>
              </SelectField>
            </div>
          </div>
        </div>

        <TableContainer>
          <table className="pms-table min-w-[780px]">
            <thead>
              <tr>
                <th>Bill #</th>
                <th>Time</th>
                <th>Outlet / Channel</th>
                <th>Table / Room</th>
                <th>Items</th>
                <th className="text-right">Subtotal</th>
                <th className="text-right">Tax</th>
                <th>Payment</th>
                <th>Status</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-label text-ink-muted">
                    No bills match the current filters.
                  </td>
                </tr>
              ) : (
                filteredBills.map((bill) => (
                  <tr key={bill.id}>
                    <td className="whitespace-nowrap font-mono font-bold text-ink">{bill.billNo}</td>
                    <td className="whitespace-nowrap font-mono text-ink-secondary">{bill.time}</td>
                    <td className="whitespace-nowrap">
                      <span className="block font-medium text-ink">{bill.outletName}</span>
                      <span className="text-micro text-ink-muted">{bill.channel}</span>
                    </td>
                    <td className="whitespace-nowrap font-mono font-semibold text-ink">{bill.tableOrRoom}</td>
                    <td className="max-w-[220px] truncate text-ink-secondary" title={bill.itemsSummary}>
                      {bill.itemsSummary}
                    </td>
                    <td className="tnum whitespace-nowrap text-right font-mono text-ink-secondary">{formatCurrency(bill.subtotal)}</td>
                    <td className="tnum whitespace-nowrap text-right font-mono text-ink-secondary">{formatCurrency(bill.tax)}</td>
                    <td className="whitespace-nowrap">
                      <Badge size="sm" tone={PAY_BADGE_TONE[bill.payment]}>
                        {bill.payment}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge size="sm" tone={bill.status === 'Settled' ? 'success' : 'danger'} dot>
                        {bill.status}
                      </Badge>
                    </td>
                    <td className="tnum whitespace-nowrap text-right font-mono font-bold text-ink">{formatCurrency(bill.total)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableContainer>
      </section>
    </div>
  );
}
