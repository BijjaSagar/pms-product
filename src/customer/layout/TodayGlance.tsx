import * as Lucide from 'lucide-react';
import type { NavTarget } from '../../shared/config/navigation';


export interface GlanceItem {
  key: string;
  label: string;
  value: string;
  detail: string;
  icon: Lucide.LucideIcon;
  target: NavTarget;
}

interface TodayGlanceProps {
  items: GlanceItem[];
  onGo: (target: NavTarget) => void;
  /** strip: one connected bar for the dashboard header. grid: cards for the drawer. */
  layout?: 'strip' | 'grid';
  className?: string;
}

/** Today's live figures. Every value is supplied by the caller from the store. */
export function TodayGlance({ items, onGo, layout = 'strip', className = '' }: TodayGlanceProps) {
  const isStrip = layout === 'strip';
  return (
    <div
      role="group"
      aria-label="Today at a glance"
      className={
        isStrip
          ? `flex items-stretch overflow-x-auto no-scrollbar rounded-xl border border-border bg-surface ${className}`
          : `grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6 ${className}`
      }
    >
      {items.map((item) => {
        const Icon = item.icon;
        const tile = isStrip
          ? 'flex-none border-l border-border first:border-l-0 px-3 py-2 xl:px-4 first:rounded-l-xl last:rounded-r-xl hover:bg-subtle'
          : 'rounded-xl border border-border/70 bg-surface p-3 hover:shadow-xs hover:bg-subtle';
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onGo(item.target)}
            title={`${item.label}: ${item.value} (${item.detail})`}
            className={`group flex min-w-0 items-center gap-2 text-left cursor-pointer transition-colors ${tile}`}
          >
            <Icon size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-micro text-ink-secondary">{item.label}</span>
              <span className="truncate text-body font-semibold tnum text-ink">{item.value}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
