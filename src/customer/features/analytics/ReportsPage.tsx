import { useCallback, useMemo, useState } from 'react';
import { Skeleton } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { Avatar, Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { BarChart, DonutChart } from '../../../shared/components/ui/charts';
import { Tabs } from '../../../shared/components/ui/controls';
import { reservationTone } from '../../../shared/utils/status';
import { inputClass } from '../../../shared/utils/styling';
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
import { Button } from '../../../shared/components/ui/primitives';
import { BUSINESS_DATE } from '../../../shared/mocks/catalog';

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
  const [activeTab, setActiveTab] = useState<AnalyticsTab>(initialTab);
  const [reopenModal, setReopenModal] = useState(false);

  // Range and Date Filters
  const [occRange, setOccRange] = useState<(typeof RANGES)[number]>('14 days');
  const [hkRange, setHkRange] = useState<(typeof RANGES)[number]>('7 days');
  const [revRange, setRevRange] = useState<(typeof RANGES)[number]>('14 days');
  const [movementDay, setMovementDay] = useState(BUSINESS_DATE);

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
      { label: 'Occupied', count: rooms?.occupied ?? 0, stroke: CHART_COLORS.primary, dot: 'bg-primary' },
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Lucide.BarChart3 size={20} className="flex-none mt-0.5 text-ink-secondary" aria-hidden="true" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-disp3 font-semibold text-ink leading-tight">
                Analytics & reports
              </h1>
            </div>
            <p className="text-label text-ink-secondary mt-1">
              Occupancy, revenue, arrivals and departures, and the audit log
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* ================= 2. HORIZONTAL TABS BAR ================= */}
      <PageTabs tabs={ANALYTICS_TABS} active={activeTab} onChange={setActiveTab} label="Reports" idPrefix="reports" panelId="reports-panel" />

      {resource.error && (
        <div className="flex items-center gap-2 rounded-2xl border border-danger-border bg-danger-bg p-4 text-label text-danger-text">
          <Lucide.AlertCircle size={16} />
          <span>Could not load analytics: {resource.error}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: EXECUTIVE OVERVIEW                                                 */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-4">
          {/* 4 Executive KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 [&>*]:min-w-0">
            {/* Occupancy Rate */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('occupancy')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('occupancy'); } }}
              className="pms-card p-4 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-ink-secondary">Current occupancy</span>
                <Lucide.BedDouble size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-disp3 font-semibold text-ink tnum">{data?.flash.rooms.total ? `${Math.round((data.flash.rooms.occupied / data.flash.rooms.total) * 100)}%` : "—"}</span>
                </div>
                <p className="text-label text-ink-secondary mt-0.5">
                  {data?.flash.rooms.ready ?? "—"} rooms available tonight
                </p>
              </div>
            </div>

            {/* Total Revenue */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('revenue')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('revenue'); } }}
              className="pms-card p-4 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-ink-secondary">Revenue (period)</span>
                <Lucide.TrendingUp size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-disp3 font-semibold text-ink tnum">
                    {revenue ? formatCurrency(Number(revenue.grossRevenue), currencyCode) : <Skeleton className="h-6 w-36" />}
                  </span>
                </div>
                <p className="text-label text-ink-secondary mt-0.5">
                  Net collected: {revenue ? formatCurrency(Number(revenue.paymentsNetCollected), currencyCode) : <Skeleton className="!inline-block h-3 w-20 align-middle" />}
                </p>
              </div>
            </div>

            {/* Average Daily Rate (ADR) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('revenue')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('revenue'); } }}
              className="pms-card p-4 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-ink-secondary">Average daily rate (ADR)</span>
                <Lucide.BarChart3 size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-disp3 font-semibold text-ink tnum">
                    {revenue ? formatCurrency(Number(revenue.adr), currencyCode) : <Skeleton className="h-6 w-28" />}
                  </span>
                </div>
                <p className="text-label text-ink-secondary mt-0.5">
                  RevPAR: {revenue ? formatCurrency(Number(revenue.revpar), currencyCode) : <Skeleton className="!inline-block h-3 w-16 align-middle" />}
                </p>
              </div>
            </div>

            {/* Daily Movements (Arrivals/Departures) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('movements')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('movements'); } }}
              className="pms-card p-4 hover:shadow-md transition-colors cursor-pointer flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-primary"
            >
              <div className="flex items-center justify-between">
                <span className="text-label font-medium text-ink-secondary">Today's guest turn</span>
                <Lucide.ArrowLeftRight size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <div className="flex items-center gap-3">
                  <div>
                    <span className="text-disp2 font-semibold text-ink tnum">{data?.flash.arrivals.length ?? "—"}</span>
                    <span className="text-micro font-semibold text-ink-secondary ml-1">Arrivals</span>
                  </div>
                  <span className="text-ink-disabled">/</span>
                  <div>
                    <span className="text-disp2 font-semibold text-ink tnum">{data?.flash.departures.length ?? "—"}</span>
                    <span className="text-micro font-semibold text-ink-secondary ml-1">Departures</span>
                  </div>
                </div>
                <p className="text-label text-ink-secondary mt-0.5">
                  {data?.flash.inHouseCount ?? "—"} currently in-house
                </p>
              </div>
            </div>
          </div>

          {/* 14-Day Demand Forecast & Room Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* 14-Day Demand Forecast Chart */}
            <div className="lg:col-span-8 pms-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Lucide.BarChart3 size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
                    <div>
                      <h2 className="text-title font-semibold text-ink ">Booked occupancy & rate (next 14 nights)</h2>
                      <p className="text-label text-ink-secondary">Bookings held now, and the average rate they were booked at</p>
                    </div>
                  </div>

                  {/* Legend & Tab Trigger */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-3 text-label text-ink-secondary bg-page px-3 py-1 rounded-xl border border-border/60">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[var(--color-primary)]" />
                        <span>Occupancy %</span>
                      </span>
                      {showRates && (
                        <span className="flex items-center gap-2 font-medium">
                          <span className="h-2 w-2 rounded-full border-2 border-dark-accent bg-soft" />
                          <span>ADR</span>
                        </span>
                      )}
                    </div>

                    <Button variant="secondary"
                      type="button"
                      onClick={() => setActiveTab('occupancy')}
                      className="cursor-pointer transition-colors flex items-center gap-1"
                    >
                      <span>Deep dive</span>
                      <Lucide.ArrowRight size={14} className="text-ink-secondary" />
                    </Button>
                  </div>
                </div>

                {/* Bar + Line Combo Chart */}
                <div className="relative h-48 w-full flex items-end pt-3">
                  {/* Y-axis left lines */}
                  <div className="absolute inset-0 flex flex-col justify-between text-micro text-ink-secondary pointer-events-none select-none">
                    <div className="border-b border-dashed border-divider pb-0.5">100%</div>
                    <div className="border-b border-dashed border-divider pb-0.5">80%</div>
                    <div className="border-b border-dashed border-divider pb-0.5">60%</div>
                    <div className="border-b border-dashed border-divider pb-0.5">40%</div>
                    <div className="border-b border-dashed border-divider pb-0.5">20%</div>
                    <div className="border-b border-border pb-0.5">0%</div>
                  </div>

                  {/* Y-axis right labels */}
                  <div className="absolute right-0 inset-y-0 flex flex-col justify-between text-micro text-ink-secondary pointer-events-none select-none text-right">
                    {showRates && [5, 4, 3, 2, 1, 0].map((n) => <div key={n}>{(n * rateStep) / 1000}K</div>)}
                  </div>

                  {/* 14 Day Bars */}
                  <div className="relative z-10 w-full pl-7 pr-8 flex items-end justify-between h-40">
                    {forecast.map((item) => (
                      <div key={item.date} className="flex flex-col items-center flex-1 h-full justify-end group relative">
                        {/* Tooltip on hover */}
                        <div className="hidden group-hover:block absolute -top-5 text-micro font-semibold bg-ink text-white rounded-md px-2 py-0.5 pointer-events-none z-30 whitespace-nowrap shadow-md">
                          {item.day} {item.month}: {item.occupancyPct}%{item.adr === null ? '' : ` · ${formatCurrency(item.adr, currencyCode)}`}
                        </div>
                        {/* The bar */}
                        <div
                          className="w-3.5 sm:w-5 md:w-6 rounded-t bg-[var(--color-primary)] group-hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
                          style={{ height: `${item.occupancyPct}%` }}
                        />
                        <span className="text-micro text-ink-secondary mt-2 leading-tight text-center font-medium">
                          {item.day}<br />
                          <span className="text-ink-secondary text-micro">{item.month}</span>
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
                </div>
              </div>

              <div className="pt-3 mt-3 border-t border-divider flex items-center justify-between text-label text-ink-secondary">
                <span className="text-label text-ink-secondary">{peak ? `Busiest night: ${peak.day} ${peak.month} (${peak.occupancyPct}% booked${peak.adr === null ? '' : ` · ${formatCurrency(peak.adr, currencyCode)} ADR`})` : 'No bookings in the next 14 nights'}</span>
                <Button variant="link"
                  type="button"
                  onClick={() => setActiveTab('occupancy')}
                  className="hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View occupancy ledger</span>
                  <Lucide.ArrowRight size={14} />
                </Button>
              </div>
            </div>

            {/* Room Status Overview (Donut Chart) */}
            <div className="lg:col-span-4 pms-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Lucide.BedDouble size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
                    <div>
                      <h2 className="text-title font-semibold text-ink ">Room status breakdown</h2>
                      <p className="text-label text-ink-secondary">Live operational room allocation</p>
                    </div>
                  </div>
                  <span className="text-label font-semibold text-ink bg-subtle px-3 py-1 rounded-xl border border-border/60">
                    {roomSlices.total} Rooms
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 py-2">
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
                      <span className="text-micro text-ink-secondary font-medium mt-0.5">Total rooms</span>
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

              <div className="pt-3 mt-3 border-t border-divider flex items-center justify-between text-label">
                <span className="text-label text-ink-secondary">Available to sell: 10 units</span>
                <Button variant="link"
                  type="button"
                  onClick={() => go({ view: 'room-overview' })}
                  className="hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Room overview</span>
                  <Lucide.ArrowRight size={14} />
                </Button>
              </div>
            </div>
          </div>

          {/* Operational & Financial Snapshot Cards */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Operational Snapshot */}
            <Card>
              <CardTitle
                icon={Lucide.Activity}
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
                <ul className="flex flex-col gap-2 mt-2">
                  {[
                    { label: 'Expected arrivals today', value: data.flash.arrivals.length, icon: Lucide.LogIn },
                    { label: 'Expected departures today', value: data.flash.departures.length, icon: Lucide.LogOut },
                    { label: 'Active In-house Guests', value: data.flash.inHouseCount, icon: Lucide.Users },
                    { label: 'Open housekeeping tasks', value: data.flash.housekeeping.open, icon: Lucide.Sparkles },
                    { label: 'Open maintenance tickets', value: data.flash.maintenance.open, icon: Lucide.Wrench },
                  ].map(({ label, value, icon: Icon }) => (
                    <li
                      key={label}
                      className="flex items-center justify-between rounded-xl border border-divider px-4 py-2 bg-page/50"
                    >
                      <span className="flex items-center gap-2 text-label font-medium text-ink">
                        <Icon size={16} className="text-ink-secondary" />
                        <span>{label}</span>
                      </span>
                      <Badge tone="neutral">{value}</Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>

            {/* Financial Snapshot */}
            <Card>
              <CardTitle
                icon={Lucide.TrendingUp}
                title="Financial snapshot"
                subtitle={
                  revenue
                    ? `${revenue.currencyCode} · ${revenue.from} through ${revenue.to}`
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
                <ul className="flex flex-col gap-2 mt-2">
                  {[
                    ['Room Revenue', formatCurrency(Number(revenue.roomRevenue), currencyCode)],
                    ['Other Incidental Revenue', formatCurrency(Number(revenue.otherRevenue), currencyCode)],
                    ['Taxes Total Collected', formatCurrency(Number(revenue.taxTotal), currencyCode)],
                    ['Net Payments Collected', formatCurrency(Number(revenue.paymentsNetCollected), currencyCode)],
                    ['Average Daily Rate / RevPAR', `${formatCurrency(Number(revenue.adr), currencyCode)} / ${formatCurrency(Number(revenue.revpar), currencyCode)}`],
                  ].map(([label, value]) => (
                    <li
                      key={label}
                      className="flex items-center justify-between border-b border-divider py-2 last:border-0 text-label"
                    >
                      <span className="text-ink-secondary font-medium">{label}</span>
                      <span className="tnum font-semibold text-ink">{value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pms-helper py-8 text-center text-label text-ink-secondary">
                  This role cannot read financial reports or no revenue data is available.
                </p>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: OCCUPANCY REPORT                                                   */}
      {/* ========================================================================= */}
      {activeTab === 'occupancy' && (
        <div className="flex flex-col gap-4">
          {/* Top Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface rounded-2xl border border-border/90 p-4">
            <div>
              <h2 className="text-title font-semibold text-ink flex items-center gap-2">
                <Lucide.BedDouble className="text-[var(--color-primary)]" size={16} />
                <span>Occupancy trends & utilization</span>
              </h2>
              <p className="text-label text-ink-secondary mt-0.5">
                Sold room nights, availability forecast, and inventory reconciliation
              </p>
            </div>

            <div className="flex items-center gap-2">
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 [&>*]:min-w-0">
            {[
              { label: 'Occupancy rate', value: occupancy ? `${occupancy.occupancyPct}%` : '—', icon: Lucide.TrendingUp, color: 'text-[var(--color-primary)]', bg: 'bg-primary/10' },
              { label: 'Total room nights', value: occupancy?.availableRoomNights ?? '—', icon: Lucide.Moon, color: 'text-ink', bg: 'bg-subtle' },
              { label: 'Sold room nights', value: occupancy?.soldRoomNights ?? '—', icon: Lucide.CalendarCheck, color: 'text-success-text', bg: 'bg-success-bg' },
              { label: 'Available tonight', value: data?.flash.rooms.ready ?? '—', icon: Lucide.BedDouble, color: 'text-info-text', bg: 'bg-info-bg' },
            ].map((item) => (
              <div key={item.label} className="bg-surface rounded-2xl border border-border/80 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-label font-medium text-ink-secondary">{item.label}</span>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${item.bg} ${item.color}`}>
                    <item.icon size={16} />
                  </span>
                </div>
                <p className="text-disp3 font-semibold text-ink tnum mt-2">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Occupancy Trend BarChart */}
          <Card elevated>
            <CardTitle
              icon={Lucide.BedDouble}
              title={`Occupancy Trend (${occRange})`}
              subtitle={occupancy ? `${occupancy.from} through ${occupancy.to}` : 'Loading occupancy data…'}
            />
            {occupancy ? (
              <div className="mt-3">
                <BarChart
                  label={`Occupancy over ${occRange}`}
                  data={[{ label: occRange, value: Number(occupancy.occupancyPct), highlight: true }]}
                />
              </div>
            ) : null}
          </Card>

          {/* Sold vs Unsold and Reconciliation */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card elevated>
              <CardTitle
                icon={Lucide.PieChart}
                title="Sold vs. Unsold Inventory"
                subtitle="Room-night utilization in this selected range"
              />
              {occupancy ? (
                <div className="mt-2">
                  <DonutChart
                    label="Sold versus unsold room nights"
                    slices={[
                      { label: 'Sold', value: occupancy.soldRoomNights, color: 'var(--color-primary)' },
                      { label: 'Unsold', value: occupancy.unsoldRoomNights, color: CHART_COLORS.warning },
                    ]}
                  />
                </div>
              ) : null}
            </Card>

            <Card elevated>
              <CardTitle
                icon={Lucide.Layers}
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
                    <div key={row.label} className="flex items-center justify-between border-b border-divider py-2 last:border-0">
                      <span className="text-ink-secondary font-medium">{row.label}</span>
                      <span className="tnum font-semibold text-ink">{row.value}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-border pt-3 mt-1">
                    <span className="font-medium text-ink">Reconciliation audit</span>
                    {occupancy.reconciliation.matches ? (
                      <span className="flex items-center gap-2 text-success-text font-semibold text-label bg-success-bg px-3 py-1 rounded-lg">
                        <Lucide.CheckCircle2 size={16} />
                        <span>Balanced & verified</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 text-warning-text font-semibold text-label bg-warning-bg px-3 py-1 rounded-lg">
                        <Lucide.AlertTriangle size={16} />
                        <span>Discrepancy found</span>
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
        <div className="flex flex-col gap-4">
          {/* Top Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface rounded-2xl border border-border/90 p-4">
            <div>
              <h2 className="text-title font-semibold text-ink flex items-center gap-2">
                <Lucide.TrendingUp className="text-success-text" size={16} />
                <span>Revenue & financial analytics</span>
              </h2>
              <p className="text-label text-ink-secondary mt-0.5">
                Average daily rate (ADR), RevPAR, gross lodging revenues, and tax collections
              </p>
            </div>

            <div className="flex items-center gap-2">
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 [&>*]:min-w-0">
            {[
              {
                label: 'Gross lodging revenue',
                val: revenue ? formatCurrency(Number(revenue.grossRevenue), currencyCode) : '—',
                Icon: Lucide.TrendingUp,
                color: 'text-success-text',
                bg: 'bg-success-bg',
              },
              {
                label: 'Average daily rate (ADR)',
                val: revenue ? formatCurrency(Number(revenue.adr), currencyCode) : '—',
                Icon: Lucide.BarChart3,
                color: 'text-primary',
                bg: 'bg-primary/10',
              },
              {
                label: 'Revenue per available room',
                val: revenue ? formatCurrency(Number(revenue.revpar), currencyCode) : '—',
                Icon: Lucide.LineChart,
                color: 'text-info-text',
                bg: 'bg-info-bg',
              },
              {
                label: 'Net payments collected',
                val: revenue ? formatCurrency(Number(revenue.paymentsNetCollected), currencyCode) : '—',
                Icon: Lucide.CreditCard,
                color: 'text-primary',
                bg: 'bg-primary/10',
              },
            ].map(({ label, val, Icon, color, bg }) => (
              <div key={label} className="bg-surface rounded-2xl border border-border/80 p-4 flex items-start justify-between">
                <div>
                  <p className="text-label font-medium text-ink-secondary">{label}</p>
                  <p className="text-disp3 font-semibold text-ink tnum mt-2">{val}</p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${bg} ${color}`}>
                  <Icon size={16} />
                </div>
              </div>
            ))}
          </div>

          {/* Revenue Breakdown Chart */}
          <Card>
            <CardTitle
              icon={Lucide.BarChart2}
              title="Revenue components breakdown"
              subtitle={revenue ? `${revenue.from} through ${revenue.to} · ${currencyCode}` : 'Loading revenue data…'}
            />
            {revenue ? (
              <div className="mt-3">
                <BarChart
                  label="Revenue components"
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
              icon={Lucide.ReceiptText}
              title="Revenue and collections ledger"
              subtitle="Accounting metrics for the selected range"
            />
            {revenue ? (
              <div className="pms-table-scroll mt-3 overflow-x-auto rounded-2xl border border-border">
                <table className="pms-table min-w-[480px]">
                  <thead>
                    <tr>
                      <th>Financial metric</th>
                      <th className="text-right">Amount / value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['Room Revenue', formatCurrency(Number(revenue.roomRevenue), currencyCode)],
                      ['Other Incidental Revenue', formatCurrency(Number(revenue.otherRevenue), currencyCode)],
                      ['Tax Total Collected', formatCurrency(Number(revenue.taxTotal), currencyCode)],
                      ['Gross Revenue Total', formatCurrency(Number(revenue.grossRevenue), currencyCode)],
                      ['Gross Payments Collected', formatCurrency(Number(revenue.paymentsCollected), currencyCode)],
                      ['Payments Refunded', formatCurrency(Number(revenue.paymentsRefunded), currencyCode)],
                      ['Net Collections', formatCurrency(Number(revenue.paymentsNetCollected), currencyCode)],
                      ['Sold Room Nights', String(revenue.soldRoomNights)],
                      ['Available Room Nights', String(revenue.availableRoomNights)],
                    ].map(([label, value]) => (
                      <tr key={label} className="transition-colors hover:bg-page/60">
                        <td className="font-medium text-ink text-label">{label}</td>
                        <td className="tnum text-right font-semibold text-ink text-label">{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Card>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: GUEST MOVEMENTS (ARRIVALS & DEPARTURES)                            */}
      {/* ========================================================================= */}
      {activeTab === 'movements' && (
        <div className="flex flex-col gap-4">
          {/* Top Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface rounded-2xl border border-border/90 p-4">
            <div>
              <h2 className="text-title font-semibold text-ink flex items-center gap-2">
                <Lucide.ArrowLeftRight className="text-[var(--color-primary)]" size={16} />
                <span>Daily guest movements manifest</span>
              </h2>
              <p className="text-label text-ink-secondary mt-0.5">
                Check-in manifests, scheduled departures, and net inventory changes
              </p>
            </div>

            <div className="flex items-center gap-2">
              {/* Date Stepper */}
              <div className="flex items-center rounded-xl border border-border bg-page p-0.5">
                <Button variant="secondary"
                  type="button"
                  title="Previous day"
                  className="w-8 flex items-center justify-center"
                  onClick={() => setMovementDay((d) => shiftDate(d, -1))}
                >
                  <Lucide.ChevronLeft size={16} />
                </Button>
                <input
                  type="date"
                  value={movementDay}
                  onChange={(e) => e.target.value && setMovementDay(e.target.value)}
                  className={inputClass('border-0 bg-transparent py-1 px-3 tnum text-label font-semibold')}
                  aria-label="Manifest business date"
                />
                <Button variant="secondary"
                  type="button"
                  title="Next day"
                  className="w-8 flex items-center justify-center"
                  onClick={() => setMovementDay((d) => shiftDate(d, 1))}
                >
                  <Lucide.ChevronRight size={16} />
                </Button>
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
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 [&>*]:min-w-0">
            {[
              { label: 'Expected arrivals', value: arrivals.length, icon: Lucide.ArrowDownLeft, color: 'text-primary', bg: 'bg-primary/10' },
              { label: 'Expected departures', value: departures.length, icon: Lucide.ArrowUpRight, color: 'text-warning-text', bg: 'bg-warning-bg' },
              { label: 'Net room change', value: netMovements >= 0 ? `+${netMovements}` : `${netMovements}`, icon: Lucide.Activity, color: netMovements >= 0 ? 'text-success-text' : 'text-danger-text', bg: netMovements >= 0 ? 'bg-success-bg' : 'bg-danger-bg' },
              { label: 'Manifest date', value: movementDay, icon: Lucide.Calendar, color: 'text-ink-secondary', bg: 'bg-subtle' },
            ].map((item) => (
              <div key={item.label} className="bg-surface rounded-2xl border border-border/80 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-label font-medium text-ink-secondary">{item.label}</span>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${item.bg} ${item.color}`}>
                    <item.icon size={16} />
                  </span>
                </div>
                <p className="text-disp3 font-semibold text-ink tnum mt-2">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Dual-Column Manifest Board */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Arrivals Column */}
            <div className="pms-card p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-divider">
                <span className="flex items-center gap-2 font-semibold text-ink text-body">
                  <Lucide.ArrowDownLeft size={16} className="text-[var(--color-primary)]" />
                  <span>Arrivals manifest</span>
                </span>
                <span className="px-3 py-0.5 rounded-md text-label font-semibold bg-primary/10 text-[var(--color-primary)]">
                  {arrivals.length} expected
                </span>
              </div>

              <ul className="flex flex-col gap-2">
                {arrivals.length === 0 ? (
                  <p className="py-8 text-center text-label text-ink-secondary">No arrivals scheduled for {movementDay}.</p>
                ) : (
                  arrivals.map((row) => (
                    <li
                      key={`${row.bookingCode}-arrival`}
                      className="flex items-center gap-3 rounded-2xl border border-border/80 p-3 bg-page/50 hover:bg-surface hover:shadow-xs transition-colors"
                    >
                      <Avatar name={row.guestName ?? 'Guest'} size={34} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-label font-semibold text-ink">{row.guestName ?? 'Guest'}</span>
                        <span className="tnum block text-label text-ink-secondary mt-0.5">
                          {row.bookingCode} · Rm {row.roomNumber ?? 'Unassigned'} · {row.nights} night{row.nights > 1 ? 's' : ''}
                        </span>
                      </div>
                      <Badge tone={reservationTone(apiReservationStatus(row.status))}>
                        {apiReservationStatus(row.status)}
                      </Badge>
                    </li>
                  ))
                )}
              </ul>
            </div>

            {/* Departures Column */}
            <div className="pms-card p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-divider">
                <span className="flex items-center gap-2 font-semibold text-ink text-body">
                  <Lucide.ArrowUpRight size={16} className="text-warning-text" />
                  <span>Departures manifest</span>
                </span>
                <span className="px-3 py-0.5 rounded-md text-label font-semibold bg-warning-bg text-warning-text">
                  {departures.length} scheduled
                </span>
              </div>

              <ul className="flex flex-col gap-2">
                {departures.length === 0 ? (
                  <p className="py-8 text-center text-label text-ink-secondary">No departures scheduled for {movementDay}.</p>
                ) : (
                  departures.map((row) => (
                    <li
                      key={`${row.bookingCode}-departure`}
                      className="flex items-center gap-3 rounded-2xl border border-border/80 p-3 bg-page/50 hover:bg-surface hover:shadow-xs transition-colors"
                    >
                      <Avatar name={row.guestName ?? 'Guest'} size={34} />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-label font-semibold text-ink">{row.guestName ?? 'Guest'}</span>
                        <span className="tnum block text-label text-ink-secondary mt-0.5">
                          {row.bookingCode} · Rm {row.roomNumber ?? 'Unassigned'}
                        </span>
                      </div>
                      <Badge tone={reservationTone(apiReservationStatus(row.status))}>
                        {apiReservationStatus(row.status)}
                      </Badge>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: AUDITS & OPERATIONS                                                */}
      {/* ========================================================================= */}
      {activeTab === 'audits' && (
        <div className="flex flex-col gap-4">
          {/* Housekeeping Performance */}
          {data?.housekeeping ? (
            <Card>
              <CardTitle
                icon={Lucide.Sparkles}
                title="Housekeeping workload"
                subtitle={`${data.housekeeping.from} to ${data.housekeeping.to} · ${data.housekeeping.totals.completionRate}% of jobs done${data.housekeeping.totals.avgCleaningMinutes === null ? '' : ` · ${data.housekeeping.totals.avgCleaningMinutes} min average clean`}`}
                action={<Tabs label="Housekeeping range" tabs={RANGES.map((r) => ({ id: r, label: r }))} active={hkRange} onChange={setHkRange} />}
              />
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 mt-2">
                {[
                  ['Cleaning jobs', String(data.housekeeping.totals.jobs)],
                  ['Done', String(data.housekeeping.totals.done)],
                  ['Inspections passed', `${data.housekeeping.inspections.passed} / ${data.housekeeping.inspections.passed + data.housekeeping.inspections.failed}`],
                  ['Repairs reported', `${data.housekeeping.maintenance.reported} (${data.housekeeping.maintenance.resolved} resolved)`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-border p-3 bg-page/50">
                    <p className="text-label text-ink-secondary font-medium">{label}</p>
                    <p className="tnum text-disp2 font-semibold text-ink mt-1">{value}</p>
                  </div>
                ))}
              </div>
              <div className="pms-table-scroll mt-4 overflow-x-auto rounded-2xl border border-border">
                <table className="pms-table min-w-[480px]">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th className="text-right">Jobs</th>
                      <th className="text-right">Done</th>
                      <th className="text-right">Open</th>
                      <th className="text-right">Avg clean (min)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.housekeeping.byPerson.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-label text-ink-secondary">No cleaning jobs in this period.</td>
                      </tr>
                    ) : null}
                    {data.housekeeping.byPerson.map((row) => (
                      <tr key={row.name ?? 'nobody'}>
                        <td className="font-medium text-ink text-label">{row.name ?? 'Not given to anyone'}</td>
                        <td className="tnum text-right text-label">{row.jobs}</td>
                        <td className="tnum text-right font-medium text-success-text text-label">{row.done}</td>
                        <td className="tnum text-right text-label">{row.open}</td>
                        <td className="tnum text-right text-label">{row.avgCleaningMinutes ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          {/* Night Audit Card */}
          {can('night-audit.read') ? (
            <Card>
              <CardTitle
                icon={Lucide.Moon}
                title="Night audit day close"
                subtitle={`Business date ${auditDate} · Advisory and day-close workflow`}
              />
              {nightAuditResource.error ? (
                <p role="alert" className="pms-helper mb-2 text-danger text-label">
                  {nightAuditResource.error}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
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
                icon={Lucide.ShieldCheck}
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
              <div className="pms-table-scroll mt-3 overflow-x-auto rounded-2xl border border-border">
                <table className="pms-table min-w-[680px]">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Action</th>
                      <th>Actor</th>
                      <th>Resource</th>
                      <th>Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.audit.rows.map((event) => (
                      <tr key={event.id} className="transition-colors hover:bg-page/60">
                        <td className="tnum text-label text-ink-secondary">{event.createdAt}</td>
                        <td className="font-medium text-ink text-label">{event.action}</td>
                        <td className="text-label text-ink">{event.actorName ?? 'System'}</td>
                        <td className="font-mono text-label text-ink-secondary">
                          {event.resourceType}
                          {event.resourceId ? ` · ${event.resourceId}` : ''}
                        </td>
                        <td>
                          <Badge tone={event.outcome === 'SUCCESS' ? 'success' : 'danger'}>
                            {event.outcome}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
        subtitle="This action will unlock transactions and reverse the business date close status."
        label="Reason for reopening"
        placeholder="e.g. Late posting correction, financial reconciliation adjustment"
        confirmLabel="Reopen Business Date"
        danger
      />
    </div>
  );
}
