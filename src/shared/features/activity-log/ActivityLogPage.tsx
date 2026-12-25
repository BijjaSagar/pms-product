import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card } from '../../components/ui/display';
import { Pagination } from '../../components/ui/controls';
import { CardSkeleton } from '../../components/feedback/Skeleton';
import { Button, SelectField, TextField } from '../../components/ui/primitives';
import { EXPORT_LIMIT, activityApi, type ActivityCategory, type ActivityEntry, type ActivityFilter, type ActivityPage } from '../../services/activityApi';
import { useApiResource } from '../../services/useApiResource';
import { toast } from '../../utils/toast';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useAuth } from '../auth/AuthContext';
import { ActivityDetailDrawer } from './ActivityDetailDrawer';
import { ActivityRow } from './ActivityRow';
import { CATEGORY_NAMES, SCOPE_TEXT, categoriesFor, dayName } from './activityMeta';
import { PageHeader } from '../../components/layout/PageHeader';
import { FilterChips, OpsEmpty } from '../../components/ui/ops';
import { useKept } from '../../../shared/navigation/address';

const PAGE_SIZE = 25;
/** Select value for "changes that belong to no property". */
const NO_PROPERTY = 'none';

type Range = 'day' | 'week' | 'month' | 'all' | 'custom';
const RANGES: Array<{ id: Range; label: string; ms: number | null }> = [
  { id: 'day', label: 'Last 24 hours', ms: 86_400_000 },
  { id: 'week', label: 'Last 7 days', ms: 7 * 86_400_000 },
  { id: 'month', label: 'Last 30 days', ms: 30 * 86_400_000 },
  { id: 'all', label: 'All time', ms: null },
  { id: 'custom', label: 'Choose dates…', ms: null },
];

/** The quick views above the list. */
type Show = 'all' | 'mine' | 'failed';

/** Start and end of a local calendar day, as the ISO instants the data layer filters on. */
const dayStart = (day: string) => new Date(`${day}T00:00:00`).toISOString();
const dayEnd = (day: string) => new Date(`${day}T23:59:59.999`).toISOString();

function download(file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/** The entries of a page under the day they happened, in the order they came. */
function byDay(entries: readonly ActivityEntry[]): Array<{ day: string; entries: ActivityEntry[] }> {
  const days: Array<{ day: string; entries: ActivityEntry[] }> = [];
  for (const entry of entries) {
    const day = dayName(entry.createdAt);
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

/**
 * Who did what, and when, for every role: the server sends each person their own part of the log. In a hotel's
 * workspace it is held to that property with `propertyId`; in the console the property is a filter.
 */
export function ActivityLogPage({ propertyId }: { propertyId?: string }) {
  const { me } = useAuth();
  const [property, setProperty] = useKept('property', '');
  const [category, setCategory] = useKept<ActivityCategory | ''>('category', '');
  const [show, setShow] = useKept<Show>('show', 'all');
  const [query, setQuery] = useKept('query', '');
  const [range, setRange] = useKept<Range>('range', 'week');
  const [from, setFrom] = useKept('from', '');
  const [to, setTo] = useKept('to', '');
  const [page, setPage] = useKept('page', 0);
  const [selected, setSelected] = useState<ActivityEntry | null>(null);
  const [exporting, setExporting] = useState(false);
  const search = useDebouncedValue(query.trim());
  // Relative ranges are measured from the moment the filter was chosen or the list refreshed, not on every render.
  const [rangeAnchor, setRangeAnchor] = useState(() => Date.now());

  const properties = (me?.user.propertyMemberships ?? []).map((m) => m.property);
  const rangeMs = RANGES.find((r) => r.id === range)?.ms ?? null;
  const filter: ActivityFilter = {
    ...(propertyId ? { propertyId } : property === NO_PROPERTY ? { noProperty: true } : property ? { propertyId: property } : {}),
    ...(category ? { category } : {}),
    ...(show === 'failed' ? { result: 'failure' } : show === 'mine' ? { mine: true } : {}),
    ...(search ? { search } : {}),
    ...(range === 'custom'
      ? { ...(from ? { from: dayStart(from) } : {}), ...(to ? { to: dayEnd(to) } : {}) }
      : rangeMs
        ? { from: new Date(rangeAnchor - rangeMs).toISOString() }
        : {}),
  };
  const log = useApiResource(() => activityApi.list({ ...filter, page: page + 1, pageSize: PAGE_SIZE }), [filter, page]);

  // Keep showing the previous page while a refresh or filter change loads, so the timeline does not blank.
  const [kept, setKept] = useState<ActivityPage | null>(null);
  if (log.data && log.data !== kept) setKept(log.data);
  const data = log.data ?? kept;

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const filtered = Boolean(property || category || show !== 'all' || search || range !== 'all');
  // Only their own entries: there is no one else to tell apart, and no other property.
  const own = data?.scope === 'own';
  const choosesProperty = !propertyId && !own && properties.length > 0;

  const change = (apply: () => void) => {
    apply();
    setPage(0);
    setSelected(null);
  };
  const chooseRange = (next: Range) =>
    change(() => {
      setRange(next);
      setRangeAnchor(Date.now());
      if (next !== 'custom') {
        setFrom('');
        setTo('');
      }
    });
  const clearAll = () =>
    change(() => {
      setProperty('');
      setCategory('');
      setShow('all');
      setQuery('');
      setRange('all');
      setFrom('');
      setTo('');
    });
  const exportCsv = async () => {
    setExporting(true);
    try {
      download(await activityApi.exportCsv(filter));
      const total = data?.total ?? 0;
      if (total > EXPORT_LIMIT) toast.warning('Exported in part', `The newest ${EXPORT_LIMIT.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} entries. Choose a shorter period for the rest.`);
      else toast.success('Exported', 'The entries that match your filters.');
    } catch (cause) {
      toast.error('Could not export', cause instanceof Error ? cause.message : undefined);
    } finally {
      setExporting(false);
    }
  };
  const reload = () => {
    setRangeAnchor(Date.now());
    log.refresh();
  };

  const views: Array<[Show, string]> = [['all', own ? 'All' : 'Everyone'], ...(own ? [] : [['mine', 'Only me'] as [Show, string]]), ['failed', 'Failed']];

  return (
    <div className="pms-page">
      <PageHeader title="Activity log" subtitle={data ? SCOPE_TEXT[data.scope] : 'Who did what, and when'} action={<>
          <Button variant="secondary" onClick={reload} icon={<Lucide.RefreshCw size={16} className={log.loading ? 'animate-spin' : ''} />}>Refresh</Button>
          {data?.canExport ? (
            <Button variant="secondary" icon={<Lucide.Download size={16} />} disabled={exporting || data.total === 0} onClick={() => void exportCsv()}>
              {exporting ? 'Exporting…' : 'Export'}
            </Button>
          ) : null}
        </>} />

      <section aria-label="Filter the activity" className="flex flex-col gap-2">
          <div className={`grid grid-cols-2 gap-3 ${choosesProperty ? 'md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]' : 'md:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]'}`}>
            <div className="relative col-span-2 md:col-span-1">
              <TextField icon={<Lucide.Search size={16} aria-hidden="true" />}
                type="search"
                value={query}
                onChange={(e) => change(() => setQuery(e.target.value))}
                placeholder={own ? 'Search' : 'Search activity or person'}
                aria-label="Search activity"
                
              />
            </div>
            <SelectField value={range} onChange={(e) => chooseRange(e.target.value as Range)} aria-label="Period">
              {RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </SelectField>
            <SelectField value={category} onChange={(e) => change(() => setCategory(e.target.value as ActivityCategory | ''))} aria-label="Area">
              <option value="">All areas</option>
              {categoriesFor(me?.user.role).map((value) => (
                <option key={value} value={value}>
                  {CATEGORY_NAMES[value]}
                </option>
              ))}
            </SelectField>
            {choosesProperty ? (
              <div className="col-span-2 md:col-span-1">
                <SelectField value={property} onChange={(e) => change(() => setProperty(e.target.value))} aria-label="Property">
                  <option value="">All properties</option>
                  <option value={NO_PROPERTY}>Not about a property</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : null}
          </div>

          {range === 'custom' ? (
            <div className="grid grid-cols-2 gap-3 md:max-w-sm">
              <TextField type="date" value={from} max={to || undefined} onChange={(e) => change(() => setFrom(e.target.value))} aria-label="From date" />
              <TextField type="date" value={to} min={from || undefined} onChange={(e) => change(() => setTo(e.target.value))} aria-label="To date" />
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <FilterChips label="Show" value={show} onChange={(next) => change(() => setShow(next))} options={views.map(([id, label]) => ({ id, label }))} />
            <p className="tnum text-label text-ink-secondary" aria-live="polite">
              {data ? `${data.total.toLocaleString('en-IN')} ${data.total === 1 ? 'entry' : 'entries'}` : ''}
            </p>
          </div>
      </section>

      <Card className="!p-0 overflow-hidden">
        {log.error ? (
          <p role="alert" className="flex flex-wrap items-center gap-2 border-b border-danger-border bg-danger-bg px-(--card-pad) py-2 text-label text-danger-text">
            <Lucide.AlertCircle size={16} aria-hidden="true" /> Could not load the activity log: {log.error}
            <Button variant="secondary" onClick={reload}>
              Try again
            </Button>
          </p>
        ) : null}

        {!data ? (
          log.error ? null : <div className="p-3"><CardSkeleton lines={6} label="Loading activity" /></div>
        ) : data.data.length === 0 ? (
          <OpsEmpty
            icon={Lucide.History}
            title={filtered ? 'Nothing matches' : 'Nothing recorded yet'}
            action={filtered ? <Button variant="secondary" onClick={clearAll}>Show everything</Button> : undefined}
          />
        ) : (
          <div className={log.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {byDay(data.data).map(({ day, entries }) => (
              <section key={day} aria-label={day}>
                <h3 className="border-b border-hairline bg-page/60 px-(--card-pad) py-2 text-body font-medium text-ink-secondary">{day}</h3>
                <ul className="divide-y divide-hairline border-b border-hairline">
                  {entries.map((entry) => (
                    <ActivityRow key={entry.id} entry={entry} showPerson={!own} showProperty={choosesProperty && !property} onOpen={() => setSelected(entry)} />
                  ))}
                </ul>
              </section>
            ))}
            {totalPages > 1 ? (
              <div className="px-(--card-pad) py-2">
                <Pagination
                  page={Math.min(page, totalPages - 1)}
                  totalPages={totalPages}
                  onChange={(next) => {
                    setPage(next);
                    setSelected(null);
                  }}
                  summary={`${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, data.total)} of ${data.total.toLocaleString('en-IN')}`}
                />
              </div>
            ) : null}
          </div>
        )}
      </Card>

      <ActivityDetailDrawer key={selected?.id} entry={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
