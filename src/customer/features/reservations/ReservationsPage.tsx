import { useCallback, useMemo, useState } from 'react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { requireActivePropertyId } from '../../../shared/services/propertyAccess';
import * as Lucide from 'lucide-react';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Avatar, Card, CardTitle, TableContainer, Badge } from '../../../shared/components/ui/display';
import { toast } from '../../../shared/utils/toast';
import type { NavTarget } from '../../../shared/config/navigation';
import { reservationApi, type ReservationRow } from '../../../shared/services/reservationApi';
import { reservationFromApi } from '../../../shared/services/adapters';
import { useApiResource } from '../../../shared/services/useApiResource';
import { displayError } from '../../../shared/services/errors';
import type { ReservationStatus } from '../../../shared/types/index';
import { Button, Checkbox, SelectField } from '../../../shared/components/ui/primitives';
import { SegmentedControl } from '../../../shared/components/ui/SegmentedControl';
import { ReservationFilterBar } from './ReservationFilterBar';
import { EMPTY_RESERVATION_FILTERS, type ReservationFilters } from './reservationFilters';
import { matchesStatusFilter } from './reservationStatusFilters';
import { stayOverlapsRange } from './reservationDateRange';
import { RoomCalendar } from './RoomCalendar';
import { ReservationDrawer, StatusPill } from './ReservationDrawer';
import { StayStepButton } from './StayStepControls';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { Pagination } from '../../../shared/components/ui/controls';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDateTime } from '../../../shared/utils/date';
import { useKept } from '../../../shared/navigation/address';

type SortKey = 'checkIn' | 'guest' | 'amount';

const VIEW_OPTIONS = [
  { id: 'calendar', label: 'Calendar', Icon: Lucide.CalendarRange },
  { id: 'list', label: 'List', Icon: Lucide.List },
] as const;

/** The data layer returns at most 200 reservations a page. */
const PAGE_SIZE = 200;
const MAX_PAGES = 25;

/** The data layer only edits a draft, confirmed or checked-in reservation. */
const isEditable = (status: ReservationStatus) =>
  status === 'Pending' || status === 'Confirmed' || status === 'Checked-in';

export function Reservations({
  initialQuery = '',
  initialViewMode = 'calendar',
  focusId,
  go,
}: {
  initialQuery?: string;
  initialViewMode?: 'list' | 'calendar';
  focusId?: string;
  go: (t: NavTarget) => void;
}) {
  const [viewMode, setViewMode] = useKept<'list' | 'calendar'>('viewMode', initialViewMode);

  const loadRows = useCallback(async () => {
    // The data layer pages at 200 rows; read every page (bounded) so the list and calendar are not cut at the newest 100.
    const all: ReservationRow[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await reservationApi.list('', undefined, page, PAGE_SIZE);
      all.push(...result.data);
      if (!result.hasMore) break;
    }
    return all.map(reservationFromApi);
  }, []);

  const resource = useApiResource(loadRows);
  const rows = useMemo(() => resource.data ?? [], [resource.data]);

  const [filters, setFilters] = useKept<ReservationFilters>('filters', { ...EMPTY_RESERVATION_FILTERS, q: initialQuery });
  const [sort, setSort] = useKept<SortKey>('sort', 'checkIn');
  const [page, setPage] = useKept('page', 0);
  const [pageSize, setPageSize] = useKept('pageSize', 10);
  const [openId, setOpenId] = useKept<string | null>('open', focusId ?? null);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const needle = filters.q.trim().toLowerCase();
    const list = rows.filter((r) => {
      const matchSearch =
        !needle ||
        r.guest.toLowerCase().includes(needle) ||
        r.id.toLowerCase().includes(needle) ||
        (r.roomNumber && r.roomNumber.toLowerCase().includes(needle));
      const matchStatus = matchesStatusFilter(r.status, filters.status);
      const matchSource = filters.source === 'All' || r.channel.toLowerCase() === filters.source.toLowerCase();
      const matchRoom = filters.roomType === 'All' || r.roomType.toLowerCase() === filters.roomType.toLowerCase();
      const matchDates = stayOverlapsRange(r.checkInIso ?? '', r.checkOutIso ?? '', filters.from, filters.to);

      return matchSearch && matchStatus && matchSource && matchRoom && matchDates;
    });

    return [...list].sort((a, b) =>
      sort === 'guest'
        ? a.guest.localeCompare(b.guest)
        : sort === 'amount'
          ? b.total - a.total
          : (a.checkInIso ?? '').localeCompare(b.checkInIso ?? '')
    );
  }, [rows, filters, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const slice = filtered.slice(safePage * pageSize, safePage * pageSize + pageSize);

  // KPI Metrics matching screenshot exactly

  const openListRow = rows.find((r) => r.id === openId) ?? null;
  const openRecordId = openListRow?.recordId;

  const detailResource = useApiResource(
    () =>
      openRecordId
        ? reservationApi
          .get(openRecordId)
          .then((detail) =>
            reservationFromApi({ ...detail, roomTypeName: openListRow?.roomType ?? null })
          )
        : Promise.resolve(null),
    [openRecordId]
  );
  const openRow = detailResource.data ?? openListRow;

  const refreshAll = () => {
    resource.refresh();
    detailResource.refresh();
  };

  const confirmReservation = async (id: string): Promise<boolean> => {
    const row = rows.find((item) => item.id === id);
    if (!row?.recordId) return false;
    // The open reservation was read most recently, so its version is the one to send.
    const version = (detailResource.data?.id === id ? detailResource.data.version : undefined) ?? row.version;
    try {
      await reservationApi.confirm(row.recordId, version);
      refreshAll();
      return true;
    } catch (error) {
      toast('Reservation action failed', { detail: displayError(error), tone: 'danger' });
      return false;
    }
  };

  /** Records an advance payment on a live reservation. */
  const recordPayment = async (
    id: string,
    payment: { amount: string; method: string; reference?: string; key?: string },
  ): Promise<boolean> => {
    const row = rows.find((item) => item.id === id);
    if (!row?.recordId) return false;
    const version = (detailResource.data?.id === id ? detailResource.data.version : undefined) ?? row.version;
    try {
      await reservationApi.addPayment(row.recordId, payment, version);
      resource.refresh();
      detailResource.refresh();
      return true;
    } catch (error) {
      toast('Payment not recorded', { detail: displayError(error), tone: 'danger' });
      return false;
    }
  };

  const amendReservation = async (
    id: string,
    patch: Record<string, unknown>
  ): Promise<boolean> => {
    try {
      await reservationApi.update(id, patch);
      resource.refresh();
      return true;
    } catch (error) {
      toast('Reservation update failed', { detail: displayError(error), tone: 'danger' });
      return false;
    }
  };

  const clearAllFilters = () => {
    setFilters(EMPTY_RESERVATION_FILTERS);
    setSort('checkIn');
    setPage(0);
  };

  const updateFilters = (patch: Partial<ReservationFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setPage(0);
  };

  const toggleSelectAll = () => {
    if (selectedRowIds.length === slice.length) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(slice.map((r) => r.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  if (resource.initialLoading) return <PageSkeleton />;

  return (
    <div className="pms-page">
      {resource.error && (
        <div className="pms-notice pms-notice-danger flex items-center gap-2">
          <Lucide.AlertCircle size={16} />
          <span>The bookings could not be loaded: {resource.error}</span>
        </div>
      )}

      <PageHeader
        title="Reservations"
        subtitle={viewMode === 'calendar' ? 'Every room, day by day. Pick empty days to start a booking' : 'Every booking, with its stay, status and total'}
        action={<>
          <SegmentedControl label="View" options={VIEW_OPTIONS} value={viewMode} onChange={setViewMode} />
          <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => go({ view: 'new-reservation' })}>New booking</Button>
        </>}
      />

      <ReservationFilterBar
        filters={filters}
        onChange={updateFilters}
        onClear={clearAllFilters}
      />

      {viewMode === 'calendar' ? (
        <RoomCalendar go={go} onReservationUpdated={() => resource.refresh()} filters={filters} />
      ) : (
        <>
          {/* ================= 5. RESERVATIONS TABLE CARD ================= */}
          <Card>
            <CardTitle
              title="Reservations"
              action={selectedRowIds.length > 0 ? <Badge tone="info">{selectedRowIds.length} selected</Badge> : undefined}
            />
            <TableContainer>
              <Table aria-label="Reservations" className="min-w-[900px]">
                {/* Table Header */}
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell className="w-10">
                      <Checkbox
                        type="checkbox"
                        checked={slice.length > 0 && selectedRowIds.length === slice.length}
                        onChange={toggleSelectAll}
                        aria-label="Select all"
                      />
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Reference
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Guest <Lucide.ArrowUpDown size={14} className="text-ink-secondary" />
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Room
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Stay dates <Lucide.ArrowUpDown size={14} className="text-ink-secondary" />
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Guests
                      </span>
                    </TableHeaderCell>

                    <TableHeaderCell>
                      <span className="flex items-center gap-1">
                        Status
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell className="text-right">
                      <span className="flex items-center justify-end gap-1">
                        Total <Lucide.ArrowUpDown size={14} className="text-ink-secondary" />
                      </span>
                    </TableHeaderCell>
                    <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                  </TableRow>
                </TableHeader>

                {/* Table Rows */}
                <TableBody>
                  {slice.map((r) => {
                    const isSelected = selectedRowIds.includes(r.id);
                    return (
                      <TableRow
                        key={r.id}
                        aria-selected={isSelected}
                      >
                        {/* Checkbox */}
                        <TableCell>
                          <Checkbox
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(r.id)}
                            aria-label={`Select ${r.id}`}
                          />
                        </TableCell>

                        {/* Reference & Created Time */}
                        <TableCell>
                          <div className="pms-pair">
                          <div className="font-medium text-ink">
                            {r.id}
                          </div>
                          <div className="whitespace-nowrap text-label text-ink-secondary">
                            {showDateTime(r.createdAt)}
                          </div>
                          </div>
                        </TableCell>

                        {/* Guest Name & Phone */}
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar name={r.guest} size={24} />
                            <div className="pms-pair">
                              <p className="font-medium text-ink">{r.guest}</p>
                              <p className="text-label text-ink-secondary">
                                Booked via {r.channel}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        {/* Room Thumbnail & Info */}
                        <TableCell>
                          {r.roomNumber ? (
                            <RoomTag>{r.roomSummary ?? r.roomNumber}</RoomTag>
                          ) : (
                            <span className="text-label text-ink-secondary">No room yet</span>
                          )}
                        </TableCell>

                        {/* Stay Dates */}
                        <TableCell className="whitespace-nowrap text-ink">
                          <span className="font-medium">
                            {r.checkIn} – {r.checkOut}
                          </span>{' '}
                          <span className="text-ink-secondary font-normal">• {r.nights}n</span>
                        </TableCell>

                        {/* Guests Count */}
                        <TableCell className="whitespace-nowrap text-ink">
                          <span className="inline-flex items-center gap-2 font-medium">
                            <Lucide.User size={16} className="text-ink-secondary" />
                            <span>{r.adults + r.children}</span>
                          </span>
                        </TableCell>

                        {/* Status */}
                        <TableCell className="whitespace-nowrap">
                          <StatusPill status={r.status} />
                        </TableCell>

                        {/* Total */}
                        <TableCell className="whitespace-nowrap text-right font-semibold text-ink tnum">
                          ₹{r.total.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </TableCell>

                        {/* Actions: Open & More */}
                        <TableCell className="whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            {r.recordId && (
                              <StayStepButton inList
                                booking={{ recordId: r.recordId, code: r.id, guest: r.guest, status: r.status, version: r.version, currencyCode: r.currencyCode }}
                                onDone={() => {
                                  resource.refresh();
                                  detailResource.refresh();
                                }}
                              />
                            )}
                            <Button variant="secondary"
                              type="button"
                              onClick={() => (r.recordId && isServerProperty(requireActivePropertyId()) ? go({ view: 'booking', focusId: r.recordId }) : setOpenId(r.id))}
                            >
                              Open
                            </Button>
                            <Button variant="secondary"
                              type="button"
                              disabled={!isEditable(r.status)}
                              title={isEditable(r.status) ? undefined : `A ${r.status.toLowerCase()} reservation can no longer be edited`}
                              onClick={() => go({ view: 'new-reservation', focusId: r.recordId ?? r.id })}
                            >
                              Edit
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {slice.length === 0 ? (
              <div className="mt-(--card-pad) flex flex-col items-center gap-2">
                <OpsEmpty icon={Lucide.CalendarX} title="No reservations match" hint="Try other dates or clear the filters" />
                <Button variant="secondary" onClick={clearAllFilters}>Clear all filters</Button>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-label text-ink-secondary">
                  <span>Rows per page</span>
                  <SelectField aria-label="Rows per page" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }} className="w-auto">
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </SelectField>
                </div>
                <Pagination page={safePage} totalPages={pages} onChange={setPage} summary={`${filtered.length} reservations`} />
              </div>
            )}
          </Card>
        </>
      )}

      {/* ================= 7. RESERVATION DETAILS DRAWER ================= */}
      <Drawer
        open={openRow !== null}
        onClose={() => setOpenId(null)}
        title={openRow ? `Reservation ${openRow.id}` : ''}
        subtitle="Booking reference, stay, charges and actions"
      >
        {openRow && (
          <ReservationDrawer
            r={openRow}
            onClose={() => setOpenId(null)}
            onConfirm={confirmReservation}
            onChanged={refreshAll}
            onPayment={recordPayment}
            onEdit={amendReservation}
            go={go}
          />
        )}
      </Drawer>

      {/* ================= 8. THEME SWATCHER MODAL ================= */}
    </div>
  );
}
