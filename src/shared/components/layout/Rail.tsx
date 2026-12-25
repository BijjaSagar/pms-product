import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../ui/primitives';

/*
 * The frame every side of the product shares: the brand at the head of the navigation rail, the labels of its
 * groups, the link that skips to the page and the strip under it. The rail's width is --rail-w (--rail-min-w
 * when it shows icons only) and the height of the brand row and the top bar is --bar-h, all in tokens.css.
 */

/** The head of the rail: the mark, the product name and which console this is. */
export function RailBrand({ subtitle, onHome, homeLabel, trailing }: {
  subtitle?: string;
  /** Makes the mark a link to the first screen. */
  onHome?: () => void;
  homeLabel?: string;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex h-(--bar-h) flex-none items-center justify-between gap-2 border-b border-border px-3">
      <div className="flex min-w-0 items-center gap-2">
        <RailMark onClick={onHome} label={homeLabel} />
        <div className="min-w-0">
          <p className="font-brand truncate text-title font-semibold leading-tight text-ink">Hotel PMX</p>
          {subtitle ? <p className="truncate text-label leading-tight text-ink-secondary">{subtitle}</p> : null}
        </div>
      </div>
      {trailing}
    </div>
  );
}

const MARK = 'flex h-8 w-8 flex-none items-center justify-center rounded-control bg-primary text-primary-foreground';

/** The product's mark, alone at the head of a narrow rail. */
export function RailMark({ onClick, label }: { onClick?: () => void; label?: string }) {
  const icon = <Lucide.Hotel size={18} aria-hidden="true" />;
  return onClick
    ? <Button variant="bare" onClick={onClick} aria-label={label} className={`${MARK} cursor-pointer`}>{icon}</Button>
    : <span aria-hidden="true" className={MARK}>{icon}</span>;
}

/** The name above a group of menu entries. */
export function RailGroupLabel({ children }: { children: string }) {
  return <p className="px-2 pb-1 text-label font-medium text-ink-muted">{children}</p>;
}

/** The first thing Tab reaches: past the navigation, to the page. */
export function SkipLink({ to }: { to: string }) {
  return (
    <a href={`#${to}`} className="sr-only border-border bg-surface text-ink focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[70] focus:rounded-control focus:border focus:px-3 focus:py-2 focus:text-body focus:font-medium">
      Skip to main content
    </a>
  );
}

/** The strip under every page. */
export function AppFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="border-t border-hairline px-4 py-2">
      <p className="tnum text-label text-ink-secondary">{children}</p>
    </footer>
  );
}
