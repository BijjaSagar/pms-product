import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card } from '../../components/ui/display';
import { Pagination } from '../../components/ui/controls';
import { CardSkeleton } from '../../components/feedback/Skeleton';
import { Button, IconButton, SelectField, TextField } from '../../components/ui/primitives';
import { TONE_CLASSES } from '../../theme/tone';
import { EXPORT_LIMIT, activityApi, type ActivityCategory, type ActivityEntry, type ActivityFilter, type ActivityPage } from '../../services/activityApi';
import { useApiResource } from '../../services/useApiResource';
import { toast } from '../../utils/toast';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useAuth } from '../auth/AuthContext';
import { ActivityDetailDrawer } from './ActivityDetailDrawer';
import { CATEGORY_NAMES, KIND_STYLES, SCOPE_TEXT, activityKind, categoriesFor, clockTime, dayName, fullStamp, roleName } from './activityMeta';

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

function ActivityRow({ entry, showPerson, showProperty, onOpen }: { entry: ActivityEntry; showPerson: boolean; showProperty: boolean; onOpen: () => void }) {
  const kind = KIND_STYLES[activityKind(entry)];
  const place = showProperty ? (entry.property?.name ?? entry.owner?.name) : undefined;
  const about = [...(showPerson ? [entry.actor.name, roleName(entry.actor.role)] : []), ...(place ? [place] : [])];
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted-surface/60 focus-visible:bg-muted-surface/60 sm:px-5"
      >
        <span title={kind.label} className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${TONE_CLASSES[kind.tone].bg} ${TONE_CLASSES[kind.tone].text}`}>
          <kind.Icon size={15} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body text-ink">
            <span className={`font-semibold ${entry.result === 'failure' ? 'text-danger-text' : ''}`}>{entry.summary}</span>
            {entry.subject ? <span className="text-ink-secondary"> · {entry.subject}</span> : null}
          </span>
          {about.length > 0 ? <span className="mt-0.5 block truncate text-label text-ink-secondary">{about.join(' · ')}</span> : null}
        </span>
        <time dateTime={entry.createdAt} title={fullStamp(entry.createdAt)} className="tnum flex-none text-label text-ink-secondary">
          {clockTime(entry.createdAt)}
        </time>
      </button>
    </li>
  );
}

/**
 * Who did what, and when, for every role: the server sends each person their own part of the log. In a hotel's
 * workspace it is held to that property with `propertyId`; in the console the property is a filter.
 */
export function ActivityLogPage({ propertyId }: { propertyId?: string }) {
  const { me } = useAuth();
  const [property, setProperty] = useState('');
  const [category, setCategory] = useState<ActivityCategory | ''>('');
  const [show, setShow] = useState<Show>('all');
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<Range>('week');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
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
    <div className="pms-page gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-disp3 font-bold leading-tight tracking-tight text-ink">Activity log</h2>
          <p className="mt-0.5 text-label text-ink-secondary">{data ? SCOPE_TEXT[data.scope] : 'Who did what, and when.'}</p>
        </div>
        <div className="flex flex-none items-center gap-2">
          <IconButton title="Refresh" aria-label="Refresh" onClick={reload}>
            <Lucide.RefreshCw size={14} className={log.loading ? 'animate-spin' : ''} />
          </IconButton>
          {data?.canExport ? (
            <Button variant="secondary" icon={<Lucide.Download size={13} />} disabled={exporting || data.total === 0} onClick={() => void exportCsv()}>
              {exporting ? 'Exporting…' : 'Export'}
            </Button>
          ) : null}
        </div>
      </header>

      <Card className="!p-0 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border px-4 pt-4 sm:px-5">
          <div className={`grid grid-cols-2 gap-2 ${choosesProperty ? 'md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]' : 'md:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]'}`}>
            <div className="relative col-span-2 md:col-span-1">
              <Lucide.Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
              <TextField
                type="search"
                value={query}
                onChange={(e) => change(() => setQuery(e.target.value))}
                placeholder={own ? 'Search' : 'Search activity or person'}
                aria-label="Search activity"
                className="!pl-8"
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
            <div className="grid grid-cols-2 gap-2 md:max-w-sm">
              <TextField type="date" value={from} max={to || undefined} onChange={(e) => change(() => setFrom(e.target.value))} aria-label="From date" />
              <TextField type="date" value={to} min={from || undefined} onChange={(e) => change(() => setTo(e.target.value))} aria-label="To date" />
            </div>
          ) : null}

          <div className="flex items-end justify-between gap-3">
            <div role="group" aria-label="Show" className="flex gap-5">
              {views.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={show === id}
                  onClick={() => change(() => setShow(id))}
                  className={`-mb-px cursor-pointer border-b-2 pb-2.5 pt-1 text-label font-semibold transition-colors ${show === id ? 'border-primary text-primary' : 'border-transparent text-ink-secondary hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="tnum pb-2.5 text-label text-ink-secondary" aria-live="polite">
              {data ? `${data.total.toLocaleString('en-IN')} ${data.total === 1 ? 'entry' : 'entries'}` : ''}
            </p>
          </div>
        </div>

        {log.error ? (
          <p role="alert" className="flex flex-wrap items-center gap-3 border-b border-danger-border bg-danger-bg px-5 py-3 text-label text-danger-text">
            <Lucide.AlertCircle size={15} aria-hidden="true" /> Could not load the activity log: {log.error}
            <button type="button" className="cursor-pointer font-semibold underline" onClick={reload}>
              Try again
            </button>
          </p>
        ) : null}

        {!data ? (
          log.error ? null : <div className="p-5"><CardSkeleton lines={6} label="Loading activity" /></div>
        ) : data.data.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
            <Lucide.History size={26} className="text-ink-muted" aria-hidden="true" />
            <p className="text-body font-semibold text-ink">{filtered ? 'Nothing matches' : 'Nothing recorded yet'}</p>
            {filtered ? (
              <button type="button" className="cursor-pointer text-label font-semibold text-primary" onClick={clearAll}>
                Show everything
              </button>
            ) : null}
          </div>
        ) : (
          <div className={log.loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
            {byDay(data.data).map(({ day, entries }) => (
              <section key={day} aria-label={day}>
                <h3 className="border-b border-divider bg-page/60 px-4 py-2 text-label font-semibold text-ink-secondary sm:px-5">{day}</h3>
                <ul className="divide-y divide-divider border-b border-divider">
                  {entries.map((entry) => (
                    <ActivityRow key={entry.id} entry={entry} showPerson={!own} showProperty={choosesProperty && !property} onOpen={() => setSelected(entry)} />
                  ))}
                </ul>
              </section>
            ))}
            {totalPages > 1 ? (
              <div className="px-4 py-3 sm:px-5">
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
