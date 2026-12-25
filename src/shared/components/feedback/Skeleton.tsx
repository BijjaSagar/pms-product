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

/** Page-level placeholder: header card plus a KPI row. Also the lazy-route fallback. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading page" role="status">
      <Card>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-1 h-4 w-64 max-w-full" />
      </Card>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card className="pms-skeleton min-h-[112px] p-3" key={i} />
        ))}
      </div>
      <CardSkeleton lines={6} label="Loading content" />
    </div>
  );
}
