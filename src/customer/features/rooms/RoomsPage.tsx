import { useCallback, useMemo } from 'react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Card, CardTitle } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { inventoryApi } from '../../../shared/services/inventoryApi';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { useApiResource } from '../../../shared/services/useApiResource';
import { useInventory } from '../inventory/inventoryContext';
import { RoomDetail, type RoomInfo } from './RoomDetail';
import { RoomFilterBar } from './RoomFilterBar';
import { EMPTY_ROOM_FILTERS, filterRooms, type RoomFilters } from './roomFilters';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { useKept } from '../../../shared/navigation/address';

export function Rooms({ focusId }: { focusId?: string } = {}) {
  const inventory = useInventory();

  const loadData = useCallback(async (): Promise<RoomInfo[]> => {
    // The rooms come from the rooms table, so read them again each time the page opens.
    await inventory.refresh();
    const rows = await inventoryApi.rooms();
    return rows.map((row) => ({
      number: row.roomNumber,
      type: row.roomTypeName ?? 'Unassigned',
      floor: Number.parseInt(row.floor ?? '0', 10) || 0,
      maxOccupancy: row.maxOccupancy ?? null,
      bedSetup: row.bedSetup ?? null,
    }));
  }, [inventory]);

  const resource = useApiResource(loadData);
  const all = useMemo(() => resource.data ?? [], [resource.data]);

  const [filters, setFilters] = useKept<RoomFilters>('filters', EMPTY_ROOM_FILTERS);
  const visibleRooms = useMemo(() => filterRooms(all, filters), [all, filters]);
  const floors = useMemo(() => {
    const byFloor = new Map<number, RoomInfo[]>();
    visibleRooms.forEach((room) => byFloor.set(room.floor, [...(byFloor.get(room.floor) ?? []), room]));
    return [...byFloor.entries()]
      .sort(([x], [y]) => x - y)
      .map(([floor, rooms]) => ({
        floor,
        rooms: [...rooms].sort((x, y) => x.number.localeCompare(y.number, undefined, { numeric: true })),
      }));
  }, [visibleRooms]);
  const roomTypes = useMemo(() => Array.from(new Set(all.map((room) => room.type))).sort(), [all]);

  const [openNo, setOpenNo] = useKept<string | null>('open', focusId ?? null);
  const openRoom = all.find((room) => room.number === openNo) ?? null;

  if (resource.initialLoading) return <PageSkeleton />;

  return (
    <div className="pms-page">
      <PageHeader title="Room overview" subtitle={`${all.length} ${all.length === 1 ? 'room' : 'rooms'} on ${new Set(all.map((room) => room.floor)).size} ${new Set(all.map((room) => room.floor)).size === 1 ? 'floor' : 'floors'}`} />
      <RoomFilterBar
        filters={filters}
        onChange={(patch) => setFilters((previous) => ({ ...previous, ...patch }))}
        onClear={() => setFilters(EMPTY_ROOM_FILTERS)}
        roomTypes={roomTypes}
      />

      {resource.error ? (
        <div role="alert" className="pms-notice pms-notice-danger flex items-center gap-2">
          <Lucide.AlertCircle size={16} />
          <span>Could not load rooms: {resource.error}</span>
        </div>
      ) : null}

      {visibleRooms.length === 0 ? (
        <OpsEmpty
          icon={Lucide.SearchX}
          title={all.length === 0 ? 'No rooms yet' : 'No rooms match these filters'}
          action={all.length > 0 ? <Button variant="secondary" type="button" onClick={() => setFilters(EMPTY_ROOM_FILTERS)}>Clear all filters</Button> : undefined}
        />
      ) : null}

      {/* A board: one card per floor, its rooms as rows */}
      {floors.length > 0 ? (
        <ul className="pms-fill grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3">
          {floors.map(({ floor, rooms: floorRooms }) => (
            <li key={floor} className="min-w-0">
              <Card className="h-full">
                <CardTitle title={`Floor ${floor}`} subtitle={`${floorRooms.length} ${floorRooms.length === 1 ? 'room' : 'rooms'}`} />
                <ul className="-mx-2">
                  {floorRooms.map((room) => (
                    <li key={room.number}>
                      <Button variant="bare"
                        onClick={() => setOpenNo(room.number)}
                        aria-label={`Open room ${room.number}, ${room.type}`}
                        className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-control p-2 text-left transition-colors hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <RoomTag>{room.number}</RoomTag>
                        <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{room.type}</span>
                        <span className="min-w-0 truncate text-label text-ink-secondary">
                          {[room.maxOccupancy !== null ? `Up to ${room.maxOccupancy}` : null, room.bedSetup].filter(Boolean).join(' · ')}
                        </span>
                        <Lucide.ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-secondary" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}

      <Drawer
        open={openRoom !== null}
        onClose={() => setOpenNo(null)}
        title={openRoom ? `Room ${openRoom.number}` : ''}
        subtitle={openRoom ? `${openRoom.type} · Floor ${openRoom.floor}` : undefined}
        footer={
          openRoom ? (
            <Button variant="secondary" onClick={() => setOpenNo(null)}>
              Close
            </Button>
          ) : undefined
        }
      >
        {openRoom ? <RoomDetail room={openRoom} /> : null}
      </Drawer>
    </div>
  );
}
