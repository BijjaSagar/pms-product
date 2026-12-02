import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../../../../shared/components/ui/primitives';
import type { Season } from '../../../../shared/services/rateApi';
import { BUSINESS_DATE } from '../../../../shared/mocks/catalog';
import { formatPct, formatSeasonPeriod } from './data';

interface Props {
  seasons: Season[];
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (season: Season) => void;
  onToggleStatus: (season: Season) => void;
  onRemove: (season: Season) => void;
}

/** Where a season stands today: in force, coming, over, or paused. */
function stateOf(season: Season): { label: string; tone: 'success' | 'info' | 'muted' } {
  if (!season.isActive) return { label: 'Paused', tone: 'muted' };
  if (season.endDate < BUSINESS_DATE) return { label: 'Over', tone: 'muted' };
  if (season.startDate > BUSINESS_DATE) return { label: 'Scheduled', tone: 'info' };
  return { label: 'In force', tone: 'success' };
}

const STATE_TEXT = { success: 'text-success-text', info: 'text-info-text', muted: 'text-ink-muted' } as const;
const STATE_DOT = { success: 'bg-success-text', info: 'bg-info-text', muted: 'bg-ink-disabled' } as const;

/** Date ranges that move every base price by a percentage. Active seasons never overlap. */
export function SeasonalityPanel({ seasons, canEdit, onAdd, onEdit, onToggleStatus, onRemove }: Props) {
  const [confirming, setConfirming] = useState<string | null>(null);
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="seasonality-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-tr from-warning-text to-warning-border text-primary-foreground shadow-xs shadow-warning-text/20">
            <Lucide.SunMedium size={18} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h2 id="seasonality-title" className="text-title font-bold tracking-tight text-ink">Seasonal Pricing</h2>
            <p className="mt-0.5 text-label text-ink-muted">Move base prices up or down for holidays, peaks and low seasons. A price set for a single day still wins.</p>
          </div>
        </div>
        {canEdit ? (
          <Button variant="primary" type="button" onClick={onAdd} icon={<Lucide.Plus size={15} />} className="w-full sm:w-auto">
            Add season
          </Button>
        ) : null}
      </div>

      {seasons.length === 0 ? (
        <p className="py-10 text-center text-body text-ink-muted">No seasons yet.{canEdit ? ' Add a season to move prices for a date range.' : ''}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {seasons.map((season) => {
            const positive = season.adjustmentPct > 0;
            const state = stateOf(season);
            return (
              <article key={season.id} className="flex min-h-[160px] flex-col justify-between rounded-card border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-control bg-primary/10 text-primary">
                      <Lucide.CalendarRange size={17} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-title font-semibold text-ink">{season.name}</h3>
                      <p className="mt-0.5 text-label text-ink-muted">{formatSeasonPeriod(season.startDate, season.endDate)}</p>
                    </div>
                  </div>
                  <span className={`tnum flex-none rounded-full px-2.5 py-1 text-label font-bold ${positive ? 'bg-warning-bg text-warning-text' : 'bg-success-bg text-success-text'}`}>
                    {formatPct(season.adjustmentPct)}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-3">
                  <span className={`inline-flex items-center gap-1.5 text-label font-semibold ${STATE_TEXT[state.tone]}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${STATE_DOT[state.tone]}`} />
                    {state.label}
                  </span>
                  {canEdit ? (
                    confirming === season.id ? (
                      <span className="flex gap-2">
                        <Button variant="secondary" type="button" onClick={() => setConfirming(null)}>Keep</Button>
                        <Button
                          variant="danger"
                          type="button"
                          onClick={() => {
                            setConfirming(null);
                            onRemove(season);
                          }}
                        >
                          Remove
                        </Button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <Button variant="link" type="button" onClick={() => onEdit(season)}>Edit</Button>
                        <Button variant="link" type="button" onClick={() => onToggleStatus(season)}>{season.isActive ? 'Pause' : 'Switch on'}</Button>
                        <Button variant="text" type="button" onClick={() => setConfirming(season.id)} className="text-danger-text hover:underline">Remove</Button>
                      </span>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
