import * as Lucide from 'lucide-react';
import type { RateHistoryEvent } from './types';
import { EmptyNote } from '../../../../shared/components/ui/ops';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

const TONE = {
  success: { icon: Lucide.Check, color: 'var(--color-success-text)', bg: 'var(--color-success-bg)' },
  info: { icon: Lucide.Info, color: 'var(--color-info-text)', bg: 'var(--color-info-bg)' },
  warning: { icon: Lucide.AlertTriangle, color: 'var(--color-warning-text)', bg: 'var(--color-warning-bg)' },
};

export function HistoryPanel({ events }: { events: RateHistoryEvent[] }) {
  return (
    <Card role="region" aria-label="Rate change history">
      <CardTitle title="Rate change history" subtitle="A local audit trail of recent rate and distribution actions" />
      {events.length ? (
        <ol className="pms-rows">
          {events.map((event) => {
            const tone = TONE[event.tone];
            const Icon = tone.icon;
            return (
              <li key={event.id} className="flex gap-2">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full" style={{ color: tone.color, background: tone.bg }}><Icon size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-body font-semibold text-ink">{event.title}</h3>
                    <time className="text-label text-ink-secondary">{event.timestamp}</time>
                  </div>
                  <p className="mt-1 text-label text-ink-secondary">{event.detail}</p>
                  <p className="mt-1 text-label text-ink-secondary">By {event.user}</p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : <EmptyNote>No rate changes yet. Changes you make to rate plans appear here</EmptyNote>}
      <div className="pms-card-foot">Changes made on this screen are kept in this browser only and reset when the page is reloaded.</div>
    </Card>
  );
}
