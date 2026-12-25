import type { ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import type { LucideIcon } from 'lucide-react';
import type { Tone } from '../../theme/tone';
import { TONE_CLASSES } from '../../theme/tone';
import { Button } from './primitives';

/*
 * Building blocks for the working pages (housekeeping, maintenance, lost and found): an
 * empty state, an error banner, filter chips and a work card. They keep those pages the same shape.
 */

/** A centred message: nothing to show yet, or a feature this property does not have. */
export function OpsEmpty({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint?: string; action?: ReactNode }) {
  return (
    <EmptyState
      role="status"
      isCompact
      title={title}
      description={hint}
      icon={<Icon size={20} aria-hidden="true" />}
      actions={action}
      className="pms-empty"
    />
  );
}

/** The same message as one quiet line, for a list inside a card. */
export function EmptyNote({ children, tone }: { children: string; tone?: 'danger' }) {
  return <EmptyState isCompact role={tone ? 'alert' : undefined} title={children} className={`pms-empty pms-empty-note ${tone ? 'is-danger' : ''}`} />;
}

/** The page could not be loaded; the last good data stays on screen under it. */
export function OpsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Banner status="error" title={message} className="pms-banner" endContent={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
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
    <SegmentedControl label={label} value={value} onChange={(id) => onChange(id as T)} className="max-w-full">
      {options.map((option) => (
        <SegmentedControlItem
          key={option.id}
          value={option.id}
          label={option.count === undefined ? option.label : `${option.label} ${option.count}`}
          icon={option.color ? <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-surface" style={{ backgroundColor: option.color }} /> : undefined}
        />
      ))}
    </SegmentedControl>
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
  const dot = tone === 'primary' ? 'bg-primary' : TONE_CLASSES[tone].dot;
  return (
    <li className="pms-card pms-pad relative flex min-w-0 flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 break-words text-title font-semibold leading-snug text-ink"><span aria-hidden="true" className={`h-2 w-2 flex-none rounded-full ${dot}`} />{title}</p>
          {subtitle ? <p className="mt-0.5 text-label text-ink-secondary">{subtitle}</p> : null}
        </div>
        {badges ? <div className="flex flex-none flex-wrap justify-end gap-2">{badges}</div> : null}
      </div>
      {children}
      {footer ? <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-2">{footer}</div> : null}
    </li>
  );
}

/** A small label with an icon, for who and where. */
export function Meta({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-label text-ink-secondary">
      <Icon size={16} className="mt-0.5 flex-none" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** Cards in a grid: one column on a phone, more as the screen allows. */
export function CardGrid({ children, label }: { children: ReactNode; label: string }) {
  return <ul aria-label={label} className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">{children}</ul>;
}
