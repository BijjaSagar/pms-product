import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { TableContainer } from '../../../shared/components/ui/display';
import { OpsEmpty, OpsError, OpsHeader } from '../../../shared/components/ui/ops';
import { TextField } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatCurrency } from '../../../shared/utils/currency';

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
  const [query, setQuery] = useState('');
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
      <OpsHeader title="Cancelled bookings" subtitle="Bookings that were cancelled, with who and why" />

      {resource.error ? <OpsError message={`Could not load the cancelled bookings: ${resource.error}`} onRetry={resource.refresh} /> : null}

      <SummaryStrip
        label="Cancelled summary"
        columns="md:grid-cols-3"
        items={[
          { label: 'Cancelled', value: String(all.length), hint: 'bookings', icon: Lucide.CalendarX2, tone: 'danger' },
          { label: 'Booking value', value: formatCurrency(lost, currency), hint: 'that did not stay', icon: Lucide.TrendingDown, tone: 'neutral' },
          { label: 'Paid on them', value: formatCurrency(kept, currency), hint: 'received before cancelling', icon: Lucide.Wallet, tone: 'info' },
        ]}
      />

      <TextField
        type="search"
        aria-label="Search cancelled bookings"
        placeholder="Search by booking, guest, room or reason"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full sm:max-w-sm"
      />

      {rows.length === 0 ? (
        <OpsEmpty
          icon={Lucide.CalendarX2}
          title={all.length === 0 ? 'No cancelled bookings' : 'Nothing matches your search'}
          hint={all.length === 0 ? 'A booking appears here as soon as it is cancelled.' : undefined}
        />
      ) : (
        <>
          <div className="hidden md:block">
            <TableContainer>
              <table className="pms-table">
                <thead>
                  <tr>
                    <th className="text-label font-semibold">BOOKING</th>
                    <th className="text-label font-semibold">GUEST</th>
                    <th className="text-label font-semibold">ROOM</th>
                    <th className="text-label font-semibold">STAY</th>
                    <th className="text-right text-label font-semibold">TOTAL</th>
                    <th className="text-right text-label font-semibold">PAID</th>
                    <th className="text-label font-semibold">REASON AND CHARGE</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className="tnum text-body font-semibold text-ink">{row.bookingCode}</td>
                      <td className="text-body text-ink">{guestOf(row)}</td>
                      <td className="text-body text-ink">{roomOf(row)}</td>
                      <td className="tnum whitespace-nowrap text-body text-ink-secondary">{row.checkInDate} → {row.checkOutDate}</td>
                      <td className="tnum text-right text-body text-ink">{money(row, totalOf(row))}</td>
                      <td className="tnum text-right text-body text-ink">{money(row, paidOf(row))}</td>
                      <td className="max-w-xs text-label text-ink-secondary">{closedText(row) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          </div>
          <ul aria-label="Cancelled bookings" className="flex flex-col gap-3 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="pms-card flex flex-col gap-1.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-title font-bold text-ink">{guestOf(row)}</p>
                  <span className="tnum flex-none text-label font-semibold text-ink-secondary">{row.bookingCode}</span>
                </div>
                <p className="text-label text-ink-secondary">Room {roomOf(row)} · {row.checkInDate} → {row.checkOutDate}</p>
                <p className="tnum text-label text-ink">{money(row, totalOf(row))} total · {money(row, paidOf(row))} paid</p>
                {closedText(row) ? <p className="rounded-lg bg-soft px-3 py-2 text-label text-ink">{closedText(row)}</p> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
