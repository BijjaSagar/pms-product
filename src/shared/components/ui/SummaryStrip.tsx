import type { LucideIcon } from 'lucide-react';
import { TONE_CLASSES } from '../../theme/tone';
import type { Tone } from '../../theme/tone';

export interface SummaryItem {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone: Tone | 'primary';
}

/** A row of headline figures: the value first, the label above it and a hint below, with a plain icon. */
export function SummaryStrip({
  items,
  label,
  columns = 'md:grid-cols-3 xl:grid-cols-5',
}: {
  items: SummaryItem[];
  label: string;
  /** Responsive column classes above the two phone columns; the default suits five items. */
  columns?: string;
}) {
  return (
    <ul aria-label={label} className={`grid grid-cols-2 gap-3 [&>li:last-child:nth-child(odd)]:col-span-2 xl:[&>li:last-child:nth-child(odd)]:col-span-1 ${columns}`}>
      {items.map(({ label: text, value, hint, icon: Icon, tone }) => (
        <li key={text} className="min-w-0 rounded-xl border border-hairline bg-surface p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-label font-medium text-ink-secondary">{text}</p>
            <Icon size={16} aria-hidden="true" className={`flex-none ${tone === 'warning' || tone === 'danger' ? TONE_CLASSES[tone].text : 'text-ink-secondary'}`} />
          </div>
          <p className="tnum mt-2 truncate text-disp2 font-semibold leading-tight text-ink">{value}</p>
          <p className="mt-0.5 truncate text-label text-ink-secondary">{hint}</p>
        </li>
      ))}
    </ul>
  );
}
