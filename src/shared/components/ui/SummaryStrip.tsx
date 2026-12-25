import { TONE_CLASSES } from '../../theme/tone';
import type { Tone } from '../../theme/tone';
import { Button } from './primitives';

export interface SummaryItem {
  label: string;
  value: string;
  hint?: string;
  tone: Tone | 'primary';
  /** Opens what the figure is about; the whole cell is the target. */
  onOpen?: () => void;
}

/**
 * The headline figures of a page in one ruled strip: the label, the figure under it and its note beside the
 * figure. In a narrow strip the note moves to the tooltip.
 */
export function SummaryStrip({
  items,
  label,
}: {
  items: SummaryItem[];
  label: string;
}) {
  return (
    <ul aria-label={label} className="@container grid grid-cols-2 gap-px overflow-hidden rounded-card border border-hairline bg-hairline max-md:[&>li:last-child:nth-child(odd)]:col-span-2 md:flex md:flex-wrap">
      {items.map(({ label: text, value, hint, tone, onOpen }) => {
        const body = (
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-label text-ink-secondary">{text}</span>
            <span className="flex min-w-0 items-baseline gap-x-2">
              <span className={`tnum flex-none text-disp2 font-semibold leading-5 ${(tone === 'warning' || tone === 'danger') && /[1-9]/.test(value) ? TONE_CLASSES[tone].text : 'text-ink'}`}>{value}</span>
              {hint ? <span className="min-w-0 truncate text-label text-ink-secondary @max-[56rem]:hidden">{hint}</span> : null}
            </span>
          </span>
        );
        return (
          <li key={text} title={hint} className="flex min-w-0 bg-surface md:flex-1 md:basis-0">
            {onOpen ? (
              <Button variant="bare" onClick={onOpen} className="w-full min-w-0 cursor-pointer !px-3 !py-2 text-left transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">{body}</Button>
            ) : (
              <div className="w-full min-w-0 px-(--card-pad,12px) py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
