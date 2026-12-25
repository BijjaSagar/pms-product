import { TableCell, TableRow } from '../ui/table';
import { EmptyNote } from '../ui/ops';
import { Card } from '../../components/ui/display';

/*
 * Loading placeholders. Every list, table and panel that waits on data
 * resource shows these instead of "Loading…" text, so the wait looks the
 * same on every screen. Row and line counts only shape the placeholder; they
 * are not data.
 */

/** One shimmering bar. Size it with width/height utilities. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`pms-skeleton block h-3 rounded-full ${className}`} />;
}

const CELL_WIDTHS = ['w-24', 'w-32', 'w-20', 'w-28', 'w-16', 'w-24'];

/** Placeholder `<tr>` rows that match the real row height of `.pms-table`. */
export function TableSkeletonRows({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, row) => (
        <TableRow key={row} aria-hidden="true">
          {Array.from({ length: cols }).map((__, col) => (
            <TableCell key={col}>
              <Skeleton className={CELL_WIDTHS[(row + col) % CELL_WIDTHS.length]} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/**
 * Body rows for a table that may be loading, failed or empty: skeleton rows
 * while loading, the error message on failure, the empty text otherwise.
 */
export function TableStateRows({
  cols,
  loading,
  error,
  empty,
  rows = 5,
}: {
  cols: number;
  loading: boolean;
  error?: string | null;
  empty: string;
  rows?: number;
}) {
  if (loading && !error) {
    return <TableSkeletonRows cols={cols} rows={rows} />;
  }
  return (
    <TableRow>
      <TableCell
        colSpan={cols}
        >
        <EmptyNote tone={error ? 'danger' : undefined}>{error ?? empty}</EmptyNote>
      </TableCell>
    </TableRow>
  );
}

/** Placeholder for a whole card or panel: a title bar and a few text lines. */
export function CardSkeleton({ lines = 4, label = 'Loading' }: { lines?: number; label?: string }) {
  return (
    <Card role="status" aria-busy="true" aria-label={label}>
      <Skeleton className="h-4 w-40" />
      <div className="mt-2 flex flex-col gap-2">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} className={i % 3 === 2 ? 'w-2/3' : 'w-full'} />
        ))}
      </div>
    </Card>
  );
}

/** What a panel shows until its data arrives: a skeleton, or the load error. */
export function PanelLoadState({ error, lines = 5, label = 'Loading' }: { error?: string | null; lines?: number; label?: string }) {
  if (error) {
    return (
      <Card className="p-4 text-center text-body text-danger-text" role="alert">
        {error}
      </Card>
    );
  }
  return <CardSkeleton lines={lines} label={label} />;
}

/** Page-level placeholder, in the shape every page has: the title, the strip of figures, then one card of rows. */
export function PageSkeleton() {
  return (
    <div className="pms-page" aria-busy="true" aria-label="Loading page" role="status">
      <div className="pms-page-header">
        <Skeleton className="h-5 max-w-56" />
      </div>
      <Card className="flex flex-wrap gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <span key={i} className={`min-w-0 flex-1 ${i > 1 ? 'max-md:hidden' : ''}`}>
            <Skeleton className="w-16" />
            <Skeleton className="mt-2 h-4 w-24 max-w-full" />
          </span>
        ))}
      </Card>
      <Card>
        <Skeleton className="h-4 w-40" />
        <div className="mt-4 flex flex-col gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className={i % 3 === 2 ? 'w-2/3' : 'w-full'} />
          ))}
        </div>
      </Card>
    </div>
  );
}

/** The frame of a side of the product while its code loads: the rail and the top bar stand where they will stay. */
export function ShellSkeleton({ rail = 'w-(--rail-w)' }: { rail?: string }) {
  return (
    <div className="flex h-dvh overflow-hidden bg-page">
      <div aria-hidden="true" className={`pms-rail hidden flex-none lg:block ${rail}`} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-hidden="true" className="h-(--bar-h) flex-none border-b border-hairline bg-surface" />
        <div className="p-3 sm:p-4">
          <PageSkeleton />
        </div>
      </div>
    </div>
  );
}
