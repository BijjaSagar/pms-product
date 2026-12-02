import * as Lucide from 'lucide-react';
import { rateApi } from '../../../../shared/services/rateApi';
import type { RateHistoryEntry } from '../../../../shared/services/rateApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { Button } from '../../../../shared/components/ui/primitives';
import { formatAmount, formatPct } from './data';

interface Props {
  propertyId: string;
}

const TARGET: Record<string, { label: string; icon: typeof Lucide.Layers }> = {
  'rate-plan': { label: 'Rate plan', icon: Lucide.Layers },
  'rate-season': { label: 'Season', icon: Lucide.CalendarRange },
  'rate-calendar': { label: 'Calendar', icon: Lucide.CalendarDays },
  promotion: { label: 'Promotion', icon: Lucide.BadgePercent },
};
const VERB: Record<string, string> = { create: 'created', update: 'changed', delete: 'removed', set: 'set for single days', bulk: 'bulk update' };
const TONE: Record<string, string> = {
  create: 'bg-success-bg text-success-text',
  delete: 'bg-danger-bg text-danger-text',
};

/** "rate-plan.create" as "Rate plan created". */
function describe(entry: RateHistoryEntry) {
  const dot = entry.action.lastIndexOf('.');
  const target = entry.action.slice(0, dot);
  const verb = entry.action.slice(dot + 1);
  return { target: TARGET[target], verb, title: `${TARGET[target]?.label ?? target} ${VERB[verb] ?? verb}` };
}

/** A short line from what the server recorded: the name or code, the dates, the days and the change. */
function summary(entry: RateHistoryEntry): string {
  const detail = entry.detail ?? {};
  const parts: string[] = [];
  if (typeof detail.name === 'string') parts.push(detail.name);
  if (typeof detail.code === 'string') parts.push(detail.code);
  if (Array.isArray(detail.plans)) parts.push(detail.plans.join(', '));
  if (typeof detail.from === 'string' && typeof detail.to === 'string') parts.push(detail.from === detail.to ? detail.from : `${detail.from} to ${detail.to}`);
  if (typeof detail.days === 'number') parts.push(`${detail.days} day${detail.days === 1 ? '' : 's'}`);
  if (typeof detail.price === 'number') parts.push(`price ${formatAmount(detail.price)}`);
  if (typeof detail.adjustPct === 'number') parts.push(`prices ${formatPct(detail.adjustPct)}`);
  if (typeof detail.adjustmentPct === 'number') parts.push(formatPct(detail.adjustmentPct));
  if (typeof detail.isActive === 'boolean') parts.push(detail.isActive ? 'switched on' : 'switched off');
  return parts.join(' · ');
}

/** The rate changes made at this property, newest first, with who made them. */
export function HistoryPanel({ propertyId }: Props) {
  const history = useApiResource(() => rateApi.history(propertyId, 100), [propertyId]);
  const entries = history.data ?? [];

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="rate-history-title">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-primary-foreground shadow-xs shadow-primary/20">
            <Lucide.History size={18} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 id="rate-history-title" className="text-title font-bold tracking-tight text-ink">Rate Change History</h2>
            <p className="mt-0.5 text-label text-ink-muted">Every change to plans, prices, seasons, restrictions and promotions.</p>
          </div>
        </div>
        <Button variant="secondary" type="button" onClick={history.refresh} icon={<Lucide.RefreshCw size={13} />}>Refresh</Button>
      </div>
      {history.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load the history: {history.error}</p>
      ) : history.data === null ? (
        <p className="py-10 text-center text-label text-ink-muted">Loading the history…</p>
      ) : entries.length === 0 ? (
        <p className="py-10 text-center text-body text-ink-muted">No rate changes yet.</p>
      ) : (
        <ol className="divide-y divide-divider">
          {entries.map((entry) => {
            const { target, verb, title } = describe(entry);
            const Icon = target?.icon ?? Lucide.Info;
            const line = summary(entry);
            return (
              <li key={entry.id} className="flex gap-3.5 py-3.5">
                <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-full ${TONE[verb] ?? 'bg-info-bg text-info-text'}`}>
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-title font-semibold text-ink">{title}</h3>
                    <time dateTime={entry.at} className="text-label text-ink-muted">{new Date(entry.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                  </div>
                  {line ? <p className="mt-1 break-words text-label text-ink-secondary">{line}</p> : null}
                  <p className="mt-1.5 text-label text-ink-muted">By {entry.actorName}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
