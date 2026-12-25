import * as Lucide from 'lucide-react';
import type { NavTarget } from '../../shared/config/navigation';
import { Button } from '../../shared/components/ui/primitives';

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
  /** strip: one bar for the header; a figure that does not fit whole wraps out of sight. grid: cards for the drawer. */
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
          ? `flex h-8 flex-wrap overflow-hidden rounded-control border border-hairline bg-surface ${className}`
          : `grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6 ${className}`
      }
    >
      {items.map((item) => {
        const Icon = item.icon;
        const tile = isStrip
          ? 'h-full flex-auto border-l border-hairline first:border-l-0 px-2 xl:px-3 hover:bg-subtle'
          : 'pms-panel !p-2 hover:bg-subtle';
        return (
          <Button variant="bare"
            key={item.key}
            onClick={() => onGo(item.target)}
            title={`${item.label}: ${item.value} (${item.detail})`}
            className={`group flex min-w-0 items-center gap-2 text-left cursor-pointer transition-colors ${tile}`}
          >
            <Icon size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
            <span className="flex min-w-0 items-baseline gap-1.5 leading-tight">
              <span className="truncate text-label text-ink-secondary">{item.label}</span>
              <span className="truncate text-body font-semibold tnum text-ink">{item.value}</span>
            </span>
          </Button>
        );
      })}
    </div>
  );
}
