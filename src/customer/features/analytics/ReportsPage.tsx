import { useCallback, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Avatar, Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { BarChart, DonutChart } from '../../../shared/components/ui/charts';
import { Tabs } from '../../../shared/components/ui/controls';
import { reservationTone } from '../../../shared/utils/status';
import type { NavTarget } from '../../../shared/config/navigation';
import { auditApi } from '../../../shared/services/auditApi';
import { nightAuditApi, newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { reportsApi } from '../../../shared/services/reportsApi';
import { apiReservationStatus } from '../../../shared/services/adapters';
import { formatCurrency } from '../../../shared/utils/currency';
import { useApiResource } from '../../../shared/services/useApiResource';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { downloadExport } from '../../../shared/services/exportDownload';
import { toast } from '../../../shared/utils/toast';
import { PromptDialog } from '../../../shared/components/ui/overlays';
import { CHART_COLORS } from '../../../shared/theme/tone';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import { BUSINESS_DATE } from '../../../shared/mocks/catalog';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate, showRange } from '../../../shared/utils/date';
import { EmptyNote, OpsEmpty } from '../../../shared/components/ui/ops';
import { useKept, useSection } from '../../../shared/navigation/address';

const RANGES = ['7 days', '14 days', '30 days'] as const;
/** Circumference of the room status ring. */
const RING = 376.99;
const daysFor = (range: (typeof RANGES)[number]) => Number.parseInt(range, 10);

function subtractDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - amount);
  return date.toISOString().slice(0, 10);
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

const FORECAST_NIGHTS = 14;

export type AnalyticsTab = 'overview' | 'occupancy' | 'revenue' | 'movements' | 'audits';

const ANALYTICS_TABS: { id: AnalyticsTab; label: string; icon: Lucide.LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: Lucide.LayoutDashboard },
  { id: 'occupancy', label: 'Occupancy', icon: Lucide.BedDouble },
  { id: 'revenue', label: 'Revenue & ADR', icon: Lucide.TrendingUp },
  { id: 'movements', label: 'Movements', icon: Lucide.ArrowLeftRight },
  { id: 'audits', label: 'Audits & ops', icon: Lucide.ShieldCheck },
];

export function Reports({
  go,
  initialTab = 'overview',
}: {
  go: (t: NavTarget) => void;
  initialTab?: AnalyticsTab;
}) {
  const { can, me } = useAuth();
  const [activeTab, setActiveTab] = useSection(initialTab, ANALYTICS_TABS.map((tab) => tab.id));
  const [reopenModal, setReopenModal] = useState(false);

  // Range and Date Filters
  const [occRange, setOccRange] = useKept<(typeof RANGES)[number]>('occupancyRange', '14 days');
  const [hkRange, setHkRange] = useKept<(typeof RANGES)[number]>('housekeepingRange', '7 days');
  const [revRange, setRevRange] = useKept<(typeof RANGES)[number]>('revenueRange', '14 days');
  const [movementDay, setMovementDay] = useKept('movementDay', BUSINESS_DATE);

  const currencyCode =
    me?.user.propertyMemberships.find((m) => m.propertyId === me.activePropertyId)?.property.currencyCode ?? 'INR';

  // Primary Data Loader
  const load = useCallback(async () => {
    const flash = await reportsApi.dailyFlash();
    const date = flash.businessDate;
    const occFrom = subtractDays(date, daysFor(occRange) - 1);
    const revFrom = subtractDays(date, daysFor(revRange) - 1);

    const [rangeOccupancy, revenue, movements, audit, housekeeping, nights] = await Promise.all([
      reportsApi.occupancy(occFrom, date),
      can('report.read.financial') ? reportsApi.revenue(revFrom, date) : Promise.resolve(null),
      reportsApi.movement(movementDay, movementDay),
      can('audit-log.read') ? auditApi.list(15) : Promise.resolve(null),
      reportsApi.housekeeping(subtractDays(date, daysFor(hkRange) - 1), date),
      reportsApi.bookedNights(date, FORECAST_NIGHTS),
    ]);

    return { flash, rangeOccupancy, revenue, movements, audit, housekeeping, nights };
  }, [can, occRange, revRange, hkRange, movementDay]);

  const resource = useApiResource(load, [occRange, revRange, hkRange, movementDay]);
  const data = resource.data;

  // The coming nights: a bar per night, and a rate point on the nights that have a booking.
  const showRates = can('report.read.financial');
  const forecast = (data?.nights ?? []).map((night) => {
    const [day, month] = new Date(`${night.date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).split(' ');
    return { ...night, day, month, adr: showRates ? night.adr : null };
  });
  // The rate axis has five steps above zero, so its top is a round multiple of five.
  const rateStep = Math.max(1000, Math.ceil(Math.max(0, ...forecast.map((n) => n.adr ?? 0)) / 5000) * 1000);
  const adrPoints = forecast.flatMap((n, i) => (n.adr === null ? [] : [{ x: Math.round(((i + 0.5) / forecast.length) * 1000), y: Math.round(140 - (n.adr / (rateStep * 5)) * 140) }]));
  const peak = forecast.reduce<(typeof forecast)[number] | null>((best, n) => (n.occupancyPct > (best?.occupancyPct ?? 0) ? n : best), null);

  // The room status ring: each status takes its share of the rooms, in order round the ring.
  const roomSlices = (() => {
    const rooms = data?.flash.rooms;
    const total = rooms?.total ?? 0;
    const parts: Array<{ label: string; count: number; stroke: string; dot: string }> = [
      { label: 'Occupied', count: rooms?.occupied ?? 0, stroke: 'var(--color-ink)', dot: 'bg-ink' },
      { label: 'Ready', count: rooms?.ready ?? 0, stroke: CHART_COLORS.success, dot: 'bg-success-text' },
      { label: 'Dirty', count: rooms?.dirty ?? 0, stroke: CHART_COLORS.warning, dot: 'bg-warning-text' },
      { label: 'To inspect', count: rooms?.toInspect ?? 0, stroke: CHART_COLORS.info, dot: 'bg-info-text' },
      { label: 'Out of service', count: rooms?.outOfService ?? 0, stroke: CHART_COLORS.danger, dot: 'bg-danger-text' },
    ];
    const other = total - parts.reduce((sum, part) => sum + part.count, 0);
    if (other > 0) parts.push({ label: 'Other', count: other, stroke: CHART_COLORS.neutral, dot: 'bg-neutral-text' });
    let offset = 0;
    const slices = parts.map((part) => {
      const length = total > 0 ? (part.count / total) * RING : 0;
      const slice = { ...part, length: length.toFixed(2), offset: offset.toFixed(2), pct: total > 0 ? Math.round((part.count / total) * 100) : 0 };
      offset += length;
      return slice;
    });
    return { total, slices };
  })();
  const auditDate = data?.flash.businessDate ?? '';

  const nightAuditResource = useApiResource(
    () => (auditDate && can('night-audit.read') ? nightAuditApi.get(auditDate) : Promise.resolve(null)),
    [auditDate, can],
  );

  const runNightAudit = async (action: 'preview' | 'close') => {
    if (!auditDate) return;
    try {
      if (action === 'preview') await nightAuditApi.preview(auditDate);
      else if (action === 'close') await nightAuditApi.close(auditDate, newIdempotencyKey(`night-audit:${auditDate}`));
      nightAuditResource.refresh();
      toast(`Night audit ${action} complete`, { detail: auditDate, tone: 'success' });
    } catch (error) {
      toast(`Night audit ${action} failed`, { detail: displayError(error), tone: 'danger' });
    }
  };

  const handleReopenSubmit = async (reason: string) => {
    if (!auditDate || !reason.trim()) return;
    try {
      await nightAuditApi.reopen(auditDate, reason.trim());
      nightAuditResource.refresh();
      setReopenModal(false);
      toast('Night audit reopened', { detail: auditDate, tone: 'success' });
    } catch (error) {
      toast('Night audit reopen failed', { detail: displayError(error), tone: 'danger' });
    }
  };

  // Movements extraction
  const movementRows = useMemo(() => data?.movements?.rows ?? [], [data?.movements?.rows]);
  const arrivals = useMemo(() => movementRows.filter((row) => row.checkInDate === movementDay), [movementRows, movementDay]);
  const departures = useMemo(() => movementRows.filter((row) => row.checkOutDate === movementDay), [movementRows, movementDay]);
  const netMovements = arrivals.length - departures.length;

  const occupancy = data?.rangeOccupancy;
  const revenue = data?.revenue;

  return (
    <div className="pms-page">
      {/* ================= 1. PAGE HEADER ================= */}
      <PageHeader
        title="Analytics"
        subtitle="Occupancy, revenue, arrivals and departures, and the audit log"
        action={<>
          {/* Refresh Data Button */}
          <Button variant="secondary"
            type="button"
            onClick={() => resource.refresh()}
            className="flex items-center gap-2 cursor-pointer"
            title="Refresh analytics data"
          >
            <Lucide.RefreshCw size={16} className={resource.loading ? 'animate-spin' : 'text-ink-secondary'} />
            <span>Refresh</span>
          </Button>
        </>}
      />

      {/* ================= 2. HORIZONTAL TABS BAR ================= */}
      <PageTabs tabs={ANALYTICS_TABS} active={activeTab} onChange={setActiveTab} label="Reports" idPrefix="reports" panelId="reports-panel" />

      {resource.error && (
        <div className="pms-notice pms-notice-danger flex items-center gap-2">
          <Lucide.AlertCircle size={16} />
          <span>Could not load analytics: {resource.error}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: EXECUTIVE OVERVIEW                                                 */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="pms-page">
          {/* 4 Executive KPI Cards */}
          <SummaryStrip
            label="The hotel in numbers"
            items={[
              { label: 'Current occupancy', value: data?.flash.rooms.total ? `${Math.round((data.flash.rooms.occupied / data.flash.rooms.total) * 100)}%` : '—', hint: `${data?.flash.rooms.ready ?? '—'} rooms available tonight`, tone: 'primary', onOpen: () => setActiveTab('occupancy') },
              { label: 'Revenue (period)', value: revenue ? formatCurrency(Number(revenue.grossRevenue), currencyCode) : '—', hint: `Net collected: ${revenue ? formatCurrency(Number(revenue.paymentsNetCollected), currencyCode) : '—'}`, tone: 'neutral', onOpen: () => setActiveTab('revenue') },
              { label: 'Average daily rate (ADR)', value: revenue ? formatCurrency(Number(revenue.adr), currencyCode) : '—', hint: `RevPAR: ${revenue ? formatCurrency(Number(revenue.revpar), currencyCode) : '—'}`, tone: 'neutral', onOpen: () => setActiveTab('revenue') },
              { label: 'Arrivals and departures today', value: `${data?.flash.arrivals.length ?? '—'} / ${data?.flash.departures.length ?? '—'}`, hint: `${data?.flash.inHouseCount ?? '—'} currently in house`, tone: 'neutral', onOpen: () => setActiveTab('movements') },
            ]}
          />

          {/* 14-Day Demand Forecast & Room Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* 14-Day Demand Forecast Chart */}
            <Card className="flex flex-col lg:col-span-8">
              <div className="contents">
                <div className="pms-card-head">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2"><h2 className="text-title font-semibold text-ink">Booked occupancy & rate (next 14 nights)</h2><p className="text-label text-ink-secondary">Bookings held now, and the average rate they were booked at</p></div>

                  {/* Legend */}
                    <div className="flex items-center gap-3 text-label text-ink-secondary">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="h-2.5 w-2.5 rounded-xs bg-primary" />
                        <span className="whitespace-nowrap">Occupancy %</span>
                      </span>
                      {showRates && (
                        <span className="flex items-center gap-2 font-medium">
                          <span className="h-2 w-2 rounded-full border-2 border-dark-accent bg-soft" />
                          <span>ADR</span>
                        </span>
                      )}
                    </div>
                </div>

                {/* Bar + Line Combo Chart */}
                {peak ? <div className="relative h-48 w-full flex items-end pt-2">
                  {/* Y-axis left lines */}
                  <div className="absolute inset-0 flex flex-col justify-between text-label text-ink-secondary pointer-events-none select-none">
                    <div className="border-b border-dashed border-hairline pb-0.5">100%</div>
                    <div className="border-b border-dashed border-hairline pb-0.5">80%</div>
                    <div className="border-b border-dashed border-hairline pb-0.5">60%</div>
                    <div className="border-b border-dashed border-hairline pb-0.5">40%</div>
                    <div className="border-b border-dashed border-hairline pb-0.5">20%</div>
                    <div className="border-b border-border pb-0.5">0%</div>
                  </div>

                  {/* Y-axis right labels */}
                  <div className="absolute right-0 inset-y-0 flex flex-col justify-between text-label text-ink-secondary pointer-events-none select-none text-right">
                    {showRates && [5, 4, 3, 2, 1, 0].map((n) => <div key={n}>{(n * rateStep) / 1000}K</div>)}
                  </div>

                  {/* 14 Day Bars */}
                  <div className="relative z-10 w-full pl-7 pr-8 flex items-end justify-between h-40">
                    {forecast.map((item, index) => (
                      <div key={item.date} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                        {/* Tooltip on hover */}
                        <div className="hidden group-hover:block absolute -top-5 text-label font-semibold bg-ink text-surface rounded-control px-2 py-0.5 pointer-events-none z-30 whitespace-nowrap shadow-md">
                          {item.day} {item.month}: {item.occupancyPct}%{item.adr === null ? '' : ` · ${formatCurrency(item.adr, currencyCode)}`}
                        </div>
                        {/* The bar */}
                        <div
                          className="w-3.5 sm:w-5 md:w-6 rounded-t bg-primary group-hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
                          style={{ height: `${item.occupancyPct}%` }}
                        />
                        <span className={`text-label text-ink-secondary mt-1 leading-tight text-center font-medium ${index % 2 ? 'max-sm:invisible' : ''}`}>
                          {item.day}<br />
                          <span className="text-ink-secondary text-label">{item.month}</span>
                        </span>
                      </div>
                    ))}

                    {/* Booked rate line */}
                    <svg className="absolute inset-0 h-40 w-full pointer-events-none overflow-visible pl-7 pr-8" viewBox="0 0 1000 140" preserveAspectRatio="none">
                      <polyline
                        fill="none"
                        stroke={CHART_COLORS.darkAccent}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={adrPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                      />
                      {adrPoints.map((p, i) => (
                        <circle key={i} cx={p.x} cy={p.y} r="3.5" fill={CHART_COLORS.soft} stroke={CHART_COLORS.darkAccent} strokeWidth="2" />
                      ))}
                    </svg>
                  </div>
                </div> : <OpsEmpty icon={Lucide.CalendarRange} title="No bookings in the next 14 nights" hint="Each night shows here as rooms are booked for it" />}
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-label text-ink-secondary">
                <span className="text-label text-ink-secondary">{peak ? `Busiest night: ${peak.day} ${peak.month} (${peak.occupancyPct}% booked${peak.adr === null ? '' : ` · ${formatCurrency(peak.adr, currencyCode)} ADR`})` : 'No bookings in the next 14 nights'}</span>
                <Button variant="secondary"
                  type="button"
                  onClick={() => setActiveTab('occupancy')}
                >
                  <span>View occupancy ledger</span>
                  <Lucide.ArrowRight size={16} />
                </Button>
              </div>
            </Card>

            {/* Room Status Overview (Donut Chart) */}
            <Card className="flex flex-col lg:col-span-4">
              <div className="contents">
                <CardTitle title="Room status breakdown" subtitle="Live operational room allocation" />

                <div className="flex items-center justify-between gap-2 py-2">
                  {/* SVG Donut Chart */}
                  <div className="relative h-32 w-32 flex-none flex items-center justify-center">
                    <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                      {roomSlices.slices.map((slice) => (
                        <circle key={slice.label} cx="80" cy="80" r="60" fill="none" stroke={slice.stroke} strokeWidth="18" strokeDasharray={`${slice.length} ${RING}`} strokeDashoffset={-slice.offset} />
                      ))}
                    </svg>

                    {/* Center Label */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-disp3 font-semibold text-ink leading-none">{roomSlices.total}</span>
                      <span className="text-label text-ink-secondary font-medium mt-0.5">Total rooms</span>
                    </div>
                  </div>

                  {/* Legend List */}
                  <div className="flex flex-col gap-2 flex-1 min-w-0">
                    {roomSlices.slices.map((slice) => (
                      <div key={slice.label} className="flex items-center justify-between text-label">
                        <span className="flex items-center gap-2 text-ink truncate">
                          <span className={`h-2 w-2 rounded-full flex-none ${slice.dot}`} />
                          <span className="font-medium">{slice.count} {slice.label}</span>
                        </span>
                        <span className="font-semibold text-ink">{slice.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-label">
                <span className="text-label text-ink-secondary">{data ? `${data.flash.rooms.ready} ready to sell tonight` : ''}</span>
                <Button variant="secondary"
                  type="button"
                  onClick={() => go({ view: 'room-overview' })}
                >
                  <span>Room overview</span>
                  <Lucide.ArrowRight size={16} />
                </Button>
              </div>
            </Card>
          </div>

          {/* Operational & Financial Snapshot Cards */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {/* Operational Snapshot */}
            <Card>
              <CardTitle
                title="Operational snapshot"
                subtitle="Front-desk movements and facility tasks"
                action={
                  data && can('report.export') ? (
                    <Button variant="secondary"
                      type="button"
                      className="flex items-center gap-2"
                      onClick={() =>
                        void downloadExport(
                          reportsApi.exportDailyFlash(data.flash.businessDate),
                          `daily-flash-${data.flash.businessDate}.csv`,
                        ).catch((error: unknown) =>
                          toast('Export failed', { detail: displayError(error), tone: 'danger' }),
                        )
                      }
                    >
                      <Lucide.Download size={16} />
                      <span>Export CSV</span>
                    </Button>
                  ) : undefined
                }
              />
              {data ? (
                <ul className="pms-rows text-body">
                  {[
                    { label: 'Expected arrivals today', value: data.flash.arrivals.length },
                    { label: 'Expected departures today', value: data.flash.departures.length },
                    { label: 'Guests in house', value: data.flash.inHouseCount },
                    { label: 'Open housekeeping tasks', value: data.flash.housekeeping.open },
                    { label: 'Open maintenance tickets', value: data.flash.maintenance.open },
                  ].map(({ label, value }) => (
                    <li key={label} className="flex items-center justify-between gap-2">
                      <span className="text-ink-secondary">{label}</span>
                      <span className="tnum font-medium text-ink">{value}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>

            {/* Financial Snapshot */}
            <Card>
              <CardTitle
                title="Financial snapshot"
                subtitle={
                  revenue
                    ? `${revenue.currencyCode} · ${showRange(revenue.from, revenue.to)}`
                    : 'Financial permission required for revenue data'
                }
                action={
                  <Button variant="secondary"
                    type="button"
                    onClick={() => setActiveTab('revenue')}
                    className="flex items-center gap-1"
                  >
                    <span>Full ledger</span>
                    <Lucide.ChevronRight size={16} />
                  </Button>
                }
              />
              {revenue ? (
                <ul className="flex flex-col gap-2 mt-1">
                  {[
                    ['Room revenue', formatCurrency(Number(revenue.roomRevenue), currencyCode)],
                    ['Other incidental revenue', formatCurrency(Number(revenue.otherRevenue), currencyCode)],
                    ['Taxes collected', formatCurrency(Number(revenue.taxTotal), currencyCode)],
                    ['Net payments collected', formatCurrency(Number(revenue.paymentsNetCollected), currencyCode)],
                    ['Average daily rate / RevPAR', `${formatCurrency(Number(revenue.adr), currencyCode)} / ${formatCurrency(Number(revenue.revpar), currencyCode)}`],
                  ].map(([label, value]) => (
                    <li
                      key={label}
                      className="flex items-center justify-between border-b border-hairline py-2 last:border-0 text-label"
                    >
                      <span className="text-ink-secondary font-medium">{label}</span>
                      <span className="tnum font-semibold text-ink">{value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>No revenue figures, or your role may not read them</EmptyNote>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: OCCUPANCY REPORT                                                   */}
      {/* ========================================================================= */}
      {activeTab === 'occupancy' && (
        <div className="pms-page">
          {/* Top Controls Bar */}
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <h2 className="text-title font-semibold text-ink">Occupancy trends</h2>
              <p className="text-label text-ink-secondary">Sold room nights, availability forecast, and inventory reconciliation</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                label="Date range"
                tabs={RANGES.map((r) => ({ id: r, label: r }))}
                active={occRange}
                onChange={setOccRange}
              />
              {can('report.export') && (
                <Button variant="secondary"
                  type="button"
                  disabled={!occupancy}
                  className="flex items-center gap-2"
                  onClick={() =>
                    occupancy &&
                    void downloadExport(reportsApi.exportOccupancy(occupancy.from, occupancy.to), 'occupancy.csv').catch(
                      (error: unknown) => toast('Export failed', { detail: displayError(error), tone: 'danger' }),
                    )
                  }
                >
                  <Lucide.Download size={16} />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>

          {/* 4 Occupancy Metric Cards */}
          <SummaryStrip
            label="Occupancy in numbers"
            items={[
              { label: 'Occupancy rate', value: occupancy ? `${occupancy.occupancyPct}%` : '—', tone: 'primary' },
              { label: 'Total room nights', value: String(occupancy?.availableRoomNights ?? '—'), tone: 'neutral' },
              { label: 'Sold room nights', value: String(occupancy?.soldRoomNights ?? '—'), tone: 'neutral' },
              { label: 'Available tonight', value: String(data?.flash.rooms.ready ?? '—'), tone: 'neutral' },
            ]}
          />

          {/* Occupancy Trend BarChart */}
          <Card>
            <CardTitle
              title="Occupancy"
              subtitle={occupancy ? `${showRange(occupancy.from, occupancy.to)}` : 'Loading occupancy data…'}
            />
            {occupancy ? (
              <div>
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="tnum text-disp3 font-semibold text-ink">{occupancy.occupancyPct}%</span>
                  <span className="tnum text-ink-secondary">{occupancy.soldRoomNights} of {occupancy.availableRoomNights} room nights sold</span>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Number(occupancy.occupancyPct))}%` }} />
                </div>
              </div>
            ) : null}
          </Card>

          {/* Sold vs Unsold and Reconciliation */}
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <Card>
              <CardTitle
                title="Sold and unsold inventory"
                subtitle="How the room nights in this range were used"
              />
              {occupancy ? (
                <div>
                  <DonutChart
                    label="Sold versus unsold room nights"
                    slices={[
                      { label: 'Sold', value: occupancy.soldRoomNights, color: 'var(--color-primary)' },
                      { label: 'Unsold', value: occupancy.unsoldRoomNights, color: 'color-mix(in srgb, var(--color-ink) 16%, var(--color-surface))' },
                    ]}
                  />
                </div>
              ) : null}
            </Card>

            <Card>
              <CardTitle
                title="Inventory reconciliation"
                subtitle="Reservation counts compared against allocated room-nights"
              />
              {occupancy ? (
                <div className="flex flex-col gap-2 text-label pt-1">
                  {[
                    { label: 'Total rooms in property', value: occupancy.rooms },
                    { label: 'Overlapping active reservations', value: occupancy.reconciliation.overlappingReservations },
                    { label: 'Expected room nights', value: occupancy.reconciliation.expectedRoomNights },
                    { label: 'Claimed room nights', value: occupancy.reconciliation.claimedRoomNights },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between border-b border-hairline py-2 last:border-0">
                      <span className="text-ink-secondary font-medium">{row.label}</span>
                      <span className="tnum font-semibold text-ink">{row.value}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-border pt-2 mt-1">
                    <span className="font-medium text-ink">Reconciliation audit</span>
                    {occupancy.reconciliation.matches ? (
                      <span className="flex items-center gap-2 text-success-text font-semibold text-label bg-success-bg px-2 py-1 rounded-control">
                        <Lucide.CheckCircle2 size={16} />
                        <span>Within the rooms you have</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 text-warning-text font-semibold text-label bg-warning-bg px-2 py-1 rounded-control">
                        <Lucide.AlertTriangle size={16} />
                        <span>More nights sold than rooms</span>
                      </span>
                    )}
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: REVENUE & ADR REPORT                                               */}
      {/* ========================================================================= */}
      {activeTab === 'revenue' && (
        <div className="pms-page">
          {/* Top Controls Bar */}
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <h2 className="text-title font-semibold text-ink">Revenue</h2>
              <p className="text-label text-ink-secondary">Average daily rate (ADR), RevPAR, gross lodging revenues, and tax collections</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                label="Date range"
                tabs={RANGES.map((r) => ({ id: r, label: r }))}
                active={revRange}
                onChange={setRevRange}
              />
              {can('report.export') && (
                <Button variant="secondary"
                  type="button"
                  disabled={!revenue}
                  className="flex items-center gap-2"
                  onClick={() =>
                    revenue &&
                    void downloadExport(reportsApi.exportRevenue(revenue.from, revenue.to), 'revenue.csv').catch(
                      (error: unknown) => toast('Export failed', { detail: displayError(error), tone: 'danger' }),
                    )
                  }
                >
                  <Lucide.Download size={16} />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>

          {/* 4 Financial KPI Cards */}
          <SummaryStrip
            label="Revenue in numbers"
            items={[
              { label: 'Average daily rate (ADR)', value: revenue ? formatCurrency(Number(revenue.adr), currencyCode) : '—', tone: 'primary' },
              { label: 'Revenue per available room', value: revenue ? formatCurrency(Number(revenue.revpar), currencyCode) : '—', tone: 'neutral' },
              { label: 'Net payments collected', value: revenue ? formatCurrency(Number(revenue.paymentsNetCollected), currencyCode) : '—', tone: 'neutral' },
            ]}
          />

          {/* Revenue Breakdown Chart */}
          <Card>
            <CardTitle
              title="Revenue components breakdown"
              subtitle={revenue ? `${showRange(revenue.from, revenue.to)} · ${currencyCode}` : 'Loading revenue data…'}
            />
            {revenue ? (
              <div>
                <BarChart
                  label="Revenue components"
                  format={(value) => formatCurrency(value, currencyCode)}
                  data={[
                    { label: 'Room revenue', value: Number(revenue.roomRevenue) },
                    { label: 'Other revenue', value: Number(revenue.otherRevenue) },
                    { label: 'Taxes total', value: Number(revenue.taxTotal) },
                    { label: 'Gross revenue', value: Number(revenue.grossRevenue), highlight: true },
                  ]}
                />
              </div>
            ) : null}
          </Card>

          {/* Revenue and Collections Accounting Ledger */}
          <Card>
            <CardTitle
              title="Revenue and collections ledger"
              subtitle="Accounting metrics for the selected range"
            />
            {revenue ? (
              <TableContainer><Table className="min-w-[480px]">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Financial metric</TableHeaderCell>
                      <TableHeaderCell className="text-right">Amount / value</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[
                      ['Room revenue', formatCurrency(Number(revenue.roomRevenue), currencyCode)],
                      ['Other incidental revenue', formatCurrency(Number(revenue.otherRevenue), currencyCode)],
                      ['Tax total collected', formatCurrency(Number(revenue.taxTotal), currencyCode)],
                      ['Gross revenue total', formatCurrency(Number(revenue.grossRevenue), currencyCode)],
                      ['Gross payments collected', formatCurrency(Number(revenue.paymentsCollected), currencyCode)],
                      ['Payments refunded', formatCurrency(Number(revenue.paymentsRefunded), currencyCode)],
                      ['Net collections', formatCurrency(Number(revenue.paymentsNetCollected), currencyCode)],
                      ['Sold room nights', String(revenue.soldRoomNights)],
                      ['Available room nights', String(revenue.availableRoomNights)],
                    ].map(([label, value]) => (
                      <TableRow key={label} className="transition-colors hover:bg-page/60">
                        <TableCell className="font-medium text-ink">{label}</TableCell>
                        <TableCell className="tnum text-right font-semibold text-ink">{value}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></TableContainer>
            ) : null}
          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: GUEST MOVEMENTS (ARRIVALS & DEPARTURES)                            */}
      {/* ========================================================================= */}
      {activeTab === 'movements' && (
        <div className="pms-page">
          {/* Top Controls Bar */}
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <h2 className="text-title font-semibold text-ink">Daily guest movements</h2>
              <p className="text-label text-ink-secondary">Check-in manifests, scheduled departures, and net inventory changes</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Date Stepper */}
              <div className="flex items-center gap-1">
                <IconButton title="Previous day" aria-label="Previous day"
                  onClick={() => setMovementDay((d) => shiftDate(d, -1))}
                >
                  <Lucide.ChevronLeft size={16} />
                </IconButton>
                <TextField
                  type="date"
                  value={movementDay}
                  onChange={(e) => e.target.value && setMovementDay(e.target.value)}
                  className={'pms-input w-auto tnum'}
                  aria-label="Manifest business date"
                />
                <IconButton title="Next day" aria-label="Next day"
                  onClick={() => setMovementDay((d) => shiftDate(d, 1))}
                >
                  <Lucide.ChevronRight size={16} />
                </IconButton>
              </div>

              {can('report.export') && (
                <Button variant="secondary"
                  type="button"
                  className="flex items-center gap-2"
                  onClick={() =>
                    void downloadExport(reportsApi.exportMovement(movementDay, movementDay), `movement-${movementDay}.csv`).catch(
                      (error: unknown) => toast('Export failed', { detail: displayError(error), tone: 'danger' }),
                    )
                  }
                >
                  <Lucide.Download size={16} />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>

          {/* 4 Movement Metric Cards */}
          <SummaryStrip
            label="Movements in numbers"
            items={[
              { label: 'Expected arrivals', value: data ? String(arrivals.length) : '—', tone: 'primary' },
              { label: 'Expected departures', value: data ? String(departures.length) : '—', tone: 'neutral' },
              { label: 'Net room change', value: !data ? '—' : netMovements > 0 ? `+${netMovements}` : `${netMovements}`, tone: netMovements < 0 ? 'danger' : 'neutral' },
              { label: 'Manifest date', value: showDate(movementDay), tone: 'neutral' },
            ]}
          />

          {/* Dual-Column Manifest Board */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {/* Arrivals Column */}
            <Card>
              <CardTitle title="Arrivals manifest" badge={<span className="tnum text-body text-ink-secondary">{arrivals.length} expected</span>} />

              {arrivals.length === 0 ? <EmptyNote>{data ? `No arrivals scheduled for ${showDate(movementDay)}` : 'Loading arrivals…'}</EmptyNote> : (
                <ul className="pms-rows">
                  {arrivals.map((row) => (
                    <li
                      key={`${row.bookingCode}-arrival`}
                      className="flex items-center gap-2"
                    >
                      <Avatar name={row.guestName ?? 'Guest'} size={24} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink">{row.guestName ?? 'Guest'}</span>
                        <span className="tnum block text-label text-ink-secondary mt-0.5">
                          {row.bookingCode} · Rm {row.roomNumber ?? 'Unassigned'} · {row.nights} night{row.nights > 1 ? 's' : ''}
                        </span>
                      </div>
                      <Badge tone={reservationTone(apiReservationStatus(row.status))}>
                        {apiReservationStatus(row.status)}
                      </Badge>
                    </li>
                    ))}
                </ul>
              )}
            </Card>

            {/* Departures Column */}
            <Card>
              <CardTitle title="Departures manifest" badge={<span className="tnum text-body text-ink-secondary">{departures.length} scheduled</span>} />

              {departures.length === 0 ? <EmptyNote>{data ? `No departures scheduled for ${showDate(movementDay)}` : 'Loading departures…'}</EmptyNote> : (
                <ul className="pms-rows">
                  {departures.map((row) => (
                    <li
                      key={`${row.bookingCode}-departure`}
                      className="flex items-center gap-2"
                    >
                      <Avatar name={row.guestName ?? 'Guest'} size={24} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink">{row.guestName ?? 'Guest'}</span>
                        <span className="tnum block text-label text-ink-secondary mt-0.5">
                          {row.bookingCode} · Rm {row.roomNumber ?? 'Unassigned'}
                        </span>
                      </div>
                      <Badge tone={reservationTone(apiReservationStatus(row.status))}>
                        {apiReservationStatus(row.status)}
                      </Badge>
                    </li>
                    ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: AUDITS & OPERATIONS                                                */}
      {/* ========================================================================= */}
      {activeTab === 'audits' && (
        <div className="pms-page">
          {/* Housekeeping Performance */}
          {data?.housekeeping ? (
            <Card>
              <CardTitle
                title="Housekeeping workload"
                subtitle={`${showRange(data.housekeeping.from, data.housekeeping.to)} · ${data.housekeeping.totals.completionRate}% of jobs done${data.housekeeping.totals.avgCleaningMinutes === null ? '' : ` · ${data.housekeeping.totals.avgCleaningMinutes} min average clean`}`}
                action={<Tabs label="Housekeeping range" tabs={RANGES.map((r) => ({ id: r, label: r }))} active={hkRange} onChange={setHkRange} />}
              />
              <div className="mb-2 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ['Cleaning jobs', String(data.housekeeping.totals.jobs)],
                  ['Done', String(data.housekeeping.totals.done)],
                  ['Inspections passed', `${data.housekeeping.inspections.passed} / ${data.housekeeping.inspections.passed + data.housekeeping.inspections.failed}`],
                  ['Repairs reported', `${data.housekeeping.maintenance.reported} (${data.housekeeping.maintenance.resolved} resolved)`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-label text-ink-secondary font-medium">{label}</p>
                    <p className="tnum text-disp2 font-semibold text-ink mt-1">{value}</p>
                  </div>
                ))}
              </div>
              <TableContainer><Table className="min-w-[480px]">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Person</TableHeaderCell>
                      <TableHeaderCell className="text-right">Jobs</TableHeaderCell>
                      <TableHeaderCell className="text-right">Done</TableHeaderCell>
                      <TableHeaderCell className="text-right">Open</TableHeaderCell>
                      <TableHeaderCell className="text-right">Avg clean (min)</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.housekeeping.byPerson.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5}><EmptyNote>No cleaning jobs in this period</EmptyNote></TableCell>
                      </TableRow>
                    ) : null}
                    {data.housekeeping.byPerson.map((row) => (
                      <TableRow key={row.name ?? 'nobody'}>
                        <TableCell className="font-medium text-ink">{row.name ?? 'Not given to anyone'}</TableCell>
                        <TableCell className="tnum text-right">{row.jobs}</TableCell>
                        <TableCell className="tnum text-right font-medium text-success-text">{row.done}</TableCell>
                        <TableCell className="tnum text-right">{row.open}</TableCell>
                        <TableCell className="tnum text-right">{row.avgCleaningMinutes ?? '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></TableContainer>
            </Card>
          ) : null}

          {/* Night Audit Card */}
          {can('night-audit.read') ? (
            <Card>
              <CardTitle
                title="Night audit day close"
                subtitle={`Business date ${showDate(auditDate)} · Advisory and day-close workflow`}
              />
              {nightAuditResource.error ? (
                <p role="alert" className="pms-helper mb-1 text-danger text-label">
                  {nightAuditResource.error}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={nightAuditResource.data?.status === 'COMPLETED' ? 'success' : 'neutral'}>
                  {nightAuditResource.data?.status ?? 'Not previewed'}
                </Badge>
                {nightAuditResource.data?.previewSummary?.exceptionCount !== undefined ? (
                  <span className="pms-helper text-label">
                    {nightAuditResource.data.previewSummary.exceptionCount} preview exceptions
                  </span>
                ) : null}
                {can('night-audit.run') ? (
                  <Button variant="secondary"
                    type="button"
                    onClick={() => void runNightAudit('preview')}
                  >
                    Run preview
                  </Button>
                ) : null}
                {can('night-audit.approve') && nightAuditResource.data?.status !== 'COMPLETED' ? (
                  <Button variant="primary"
                    type="button"
                    onClick={() => void runNightAudit('close')}
                  >
                    Close business date
                  </Button>
                ) : null}
                {can('night-audit.approve') && nightAuditResource.data?.status === 'COMPLETED' ? (
                  <Button variant="secondary"
                    type="button"
                    className="text-warning-text border-warning-border bg-warning-bg"
                    onClick={() => setReopenModal(true)}
                  >
                    Reopen business date
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : null}

          {/* Audit Events Table */}
          {data?.audit ? (
            <Card>
              <CardTitle
                title="Recent managerial & system audits"
                subtitle={`${data.audit.total} events recorded · latest ${data.audit.returned} shown`}
                action={
                  can('audit-log.export') ? (
                    <Button variant="secondary"
                      type="button"
                      className="flex items-center gap-2"
                      onClick={() =>
                        void downloadExport(auditApi.export(), 'audit-log.csv').catch((error: unknown) =>
                          toast('Audit export failed', { detail: displayError(error), tone: 'danger' }),
                        )
                      }
                    >
                      <Lucide.Download size={16} />
                      <span>Export CSV</span>
                    </Button>
                  ) : undefined
                }
              />
              <TableContainer><Table className="min-w-[680px]">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Timestamp</TableHeaderCell>
                      <TableHeaderCell>Action</TableHeaderCell>
                      <TableHeaderCell>Actor</TableHeaderCell>
                      <TableHeaderCell>Resource</TableHeaderCell>
                      <TableHeaderCell>Outcome</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.audit.rows.map((event) => (
                      <TableRow key={event.id} className="transition-colors hover:bg-page/60">
                        <TableCell className="tnum text-ink-secondary">{event.createdAt}</TableCell>
                        <TableCell className="font-medium text-ink">{event.action}</TableCell>
                        <TableCell className="text-ink">{event.actorName ?? 'System'}</TableCell>
                        <TableCell className="text-ink-secondary">
                          {event.resourceType}
                          {event.resourceId ? ` · ${event.resourceId}` : ''}
                        </TableCell>
                        <TableCell>
                          <Badge tone={event.outcome === 'SUCCESS' ? 'success' : 'danger'}>
                            {event.outcome}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></TableContainer>
            </Card>
          ) : null}
        </div>
      )}

      {/* Night Audit Reopen PromptDialog */}
      <PromptDialog
        open={reopenModal}
        onClose={() => setReopenModal(false)}
        onSubmit={handleReopenSubmit}
        title={`Reopen night audit for ${auditDate}`}
        subtitle="This action will unlock transactions and reverse the business date close status"
        label="Reason for reopening"
        placeholder="e.g. Late posting correction, financial reconciliation adjustment"
        confirmLabel="Reopen business date"
        danger
      />
    </div>
  );
}
