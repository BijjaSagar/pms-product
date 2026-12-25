import { useCallback } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { TableContainer } from '../../../shared/components/ui/display';
import { OpsEmpty, OpsError } from '../../../shared/components/ui/ops';
import { TextField } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatCurrency } from '../../../shared/utils/currency';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showRange } from '../../../shared/utils/date';
import { useKept } from '../../../shared/navigation/address';

const PAGE_SIZE = 200;
const MAX_PAGES = 25;

const guestOf = (row: ReservationRow) =>
  row.guestName || row.guest?.name || [row.guest?.firstName, row.guest?.lastName].filter(Boolean).join(' ') || 'Guest';
const roomOf = (row: ReservationRow) => row.roomNumber || row.roomSummary || '—';
const money = (row: ReservationRow, value: number) => formatCurrency(value, row.currencyCode ?? 'INR');
const paidOf = (row: ReservationRow) => Number(row.paidAmount ?? row.paid ?? 0);
const totalOf = (row: ReservationRow) => Number(row.totalAmount ?? 0);

/** Why it was cancelled and what it cost; older bookings have both in the staff note. */
const closedText = (row: ReservationRow): string => {
  if (!row.closing?.reason) return row.internalNotes ?? '';
  const charge = Number(row.closing.charge) + Number(row.closing.tax);
  return `${row.closing.reason} · ${charge > 0 ? `charge ${money(row, charge)} with GST` : 'free of charge'}`;
};

/** Every booking that was cancelled, with the reason and charge written when it was cancelled. */
export function CancelledBookings() {
  const [query, setQuery] = useKept('query', '');
  const load = useCallback(async () => {
    const all: ReservationRow[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await reservationApi.list('', 'CANCELLED', page, PAGE_SIZE);
      all.push(...result.data);
      if (!result.hasMore) break;
    }
    return all;
  }, []);
  const resource = useApiResource(load, []);

  if (resource.initialLoading) return <PageSkeleton />;

  const needle = query.trim().toLowerCase();
  const rows = (resource.data ?? []).filter(
    (row) => !needle || [row.bookingCode, guestOf(row), roomOf(row), closedText(row)].some((value) => value.toLowerCase().includes(needle)),
  );
  const all = resource.data ?? [];
  const lost = all.reduce((sum, row) => sum + totalOf(row), 0);
  const kept = all.reduce((sum, row) => sum + paidOf(row), 0);
  const currency = all[0]?.currencyCode ?? 'INR';

  return (
    <div className="pms-page pms-animate-fade-in">
      <PageHeader title="Cancelled bookings" subtitle="Bookings that were cancelled, with who and why" />

      {resource.error ? <OpsError message={`Could not load the cancelled bookings: ${resource.error}`} onRetry={resource.refresh} /> : null}

      <SummaryStrip
        label="Cancelled summary"
        items={[
          { label: 'Cancelled', value: String(all.length), hint: 'Bookings', tone: 'danger' },
          { label: 'Booking value', value: formatCurrency(lost, currency), hint: 'For stays that did not happen', tone: 'neutral' },
          { label: 'Paid on them', value: formatCurrency(kept, currency), hint: 'Received before cancelling', tone: 'info' },
        ]}
      />

      <TextField
        type="search"
        aria-label="Search cancelled bookings"
        icon={<Lucide.Search size={16} aria-hidden="true" />} placeholder="Booking, guest, room or reason"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full sm:max-w-sm"
      />

      {rows.length === 0 ? (
        <OpsEmpty
          icon={Lucide.CalendarX2}
          title={all.length === 0 ? 'No cancelled bookings' : 'Nothing matches your search'}
          hint={all.length === 0 ? 'A booking appears here as soon as it is cancelled' : undefined}
        />
      ) : (
        <>
          <TableContainer className="pms-fill hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Booking</TableHeaderCell>
                  <TableHeaderCell>Guest</TableHeaderCell>
                  <TableHeaderCell>Room</TableHeaderCell>
                  <TableHeaderCell>Stay</TableHeaderCell>
                  <TableHeaderCell className="text-right">Total</TableHeaderCell>
                  <TableHeaderCell className="text-right">Paid</TableHeaderCell>
                  <TableHeaderCell>Reason and charge</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="tnum font-medium text-ink">{row.bookingCode}</TableCell>
                    <TableCell className="text-ink">{guestOf(row)}</TableCell>
                    <TableCell className="text-ink">{roomOf(row)}</TableCell>
                    <TableCell className="tnum whitespace-nowrap text-ink-secondary">{showRange(row.checkInDate.slice(0, 10), row.checkOutDate.slice(0, 10))}</TableCell>
                    <TableCell className="tnum text-right text-ink">{money(row, totalOf(row))}</TableCell>
                    <TableCell className="tnum text-right text-ink">{money(row, paidOf(row))}</TableCell>
                    <TableCell className="max-w-xs text-ink-secondary">{closedText(row) || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <ul aria-label="Cancelled bookings" className="flex flex-col gap-2 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="pms-card pms-pad flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-title font-semibold text-ink">{guestOf(row)}</p>
                  <span className="tnum flex-none text-label font-medium text-ink-secondary">{row.bookingCode}</span>
                </div>
                <p className="text-label text-ink-secondary">Room {roomOf(row)} · {showRange(row.checkInDate.slice(0, 10), row.checkOutDate.slice(0, 10))}</p>
                <p className="tnum text-label text-ink">{money(row, totalOf(row))} total · {money(row, paidOf(row))} paid</p>
                {closedText(row) ? <p className="rounded-control bg-subtle px-2 py-2 text-label text-ink">{closedText(row)}</p> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
