import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Tone } from '../../theme/tone';
import { TONE_CLASSES } from '../../theme/tone';

/*
 * Building blocks for the working pages (housekeeping, maintenance, lost and found): a header, an
 * empty state, an error banner, filter chips and a work card. They keep those pages the same shape.
 */

/** Page title with the primary action at the far end. */
export function OpsHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-disp3 font-bold leading-tight text-ink">{title}</h1>
        <p className="text-body text-ink-secondary">{subtitle}</p>
      </div>
      {action}
    </header>
  );
}

/** A centred message: nothing to show yet, or a feature this property does not have. */
export function OpsEmpty({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface px-6 py-10 text-center" role="status">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-soft text-ink-secondary">
        <Icon size={20} aria-hidden="true" />
      </span>
      <p className="text-body font-semibold text-ink">{title}</p>
      {hint ? <p className="max-w-sm text-label text-ink-secondary">{hint}</p> : null}
    </div>
  );
}

/** The page could not be loaded; the last good data stays on screen under it. */
export function OpsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-body text-danger-text" role="alert">
      <Lucide.AlertCircle size={18} aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      <button type="button" onClick={onRetry} className="cursor-pointer text-label font-semibold underline">Try again</button>
    </div>
  );
}

export interface ChipOption<T extends string> {
  id: T;
  label: string;
  /** How many items are behind it. */
  count?: number;
  /** A swatch colour set by the hotel (room statuses). */
  color?: string;
}

/** A row of toggle chips for filtering one list. */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-label font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${
              active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-surface text-ink-secondary hover:bg-soft hover:text-ink'
            }`}
          >
            {option.color ? <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-surface" style={{ backgroundColor: option.color }} /> : null}
            {option.label}
            {option.count !== undefined ? <span className="tnum opacity-80">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** A card for one job, repair or item: a coloured edge for how urgent it is, then the content. */
export function WorkCard({ tone, title, subtitle, badges, children, footer }: {
  tone: Tone | 'primary';
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const edge = tone === 'primary' ? 'bg-primary' : TONE_CLASSES[tone].dot;
  return (
    <li className="pms-card relative flex min-w-0 flex-col gap-3 overflow-hidden p-4 pl-5">
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${edge}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-title font-bold leading-snug text-ink">{title}</p>
          {subtitle ? <p className="mt-0.5 text-label text-ink-secondary">{subtitle}</p> : null}
        </div>
        {badges ? <div className="flex flex-none flex-wrap justify-end gap-1.5">{badges}</div> : null}
      </div>
      {children}
      {footer ? <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-3">{footer}</div> : null}
    </li>
  );
}

/** A small label with an icon, for who and where. */
export function Meta({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-label text-ink-secondary">
      <Icon size={14} className="mt-0.5 flex-none" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** Cards in a grid: one column on a phone, more as the screen allows. */
export function CardGrid({ children, label }: { children: ReactNode; label: string }) {
  return <ul aria-label={label} className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">{children}</ul>;
}
