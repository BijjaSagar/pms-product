import { useCallback, useState } from 'react';
import { propertyApi, type PropertyDetails } from '../../../../shared/services/propertyApi';
import { roomListingApi, type RoomDetails } from '../../../../shared/services/roomListingApi';
import { isServerProperty } from '../../../../shared/services/serverProperty';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { useInventory } from '../../inventory/inventoryContext';
import { NotStoredNote } from '../components/SettingsKit';
import { RoomCategoryDialog } from '../components/RoomCategoryDialog';
import { CategoryOrderList } from '../room-settings/CategoryOrderList';
import { sortByChartOrder } from '../room-settings/chartOrder';
import { FloorsSection } from '../room-settings/FloorsSection';
import { useFloorPlanEditor } from '../room-settings/useFloorPlanEditor';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { SummaryStrip, type SummaryItem } from '../../../../shared/components/ui/SummaryStrip';

export function RoomSetup2Tab({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const load = useCallback(() => roomListingApi.list(propertyId), [propertyId]);
  const resource = useApiResource(load);
  const [busy, setBusy] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  // Rooms placed on the floor plan must reach the reservation screens, which read the app-wide inventory.
  const { refresh: refreshInventory } = useInventory();
  const propertyResource = useApiResource(
    () => propertyApi.get(propertyId).catch(() => null as PropertyDetails | null),
    [propertyId],
  );

  const rooms = resource.data ?? [];
  const ordered = sortByChartOrder(rooms);
  // Looked up by id so the open dialog shows fresh data after a save.
  const viewing = rooms.find((room) => room.id === viewingId) ?? null;
  const totalRooms = propertyResource.data?.totalRooms ?? null;
  const floorEditor = useFloorPlanEditor({
    propertyId,
    rooms,
    totalRooms,
    propertyFloors: propertyResource.data?.numberOfFloors,
    onSaved: () => {
      propertyResource.refresh();
      void refreshInventory();
    },
  });

  const linked = rooms.reduce((sum, room) => sum + room.roomCount, 0);
  const unlinked = totalRooms === null ? null : Math.max(totalRooms - linked, 0);
  const withoutBeds = rooms.filter((room) => Object.keys(room.bedTypes).length === 0).length;
  const stats: SummaryItem[] = [
    { label: 'Categories', value: String(rooms.length), hint: 'Room types you sell', tone: 'primary' },
    { label: 'Rooms', value: totalRooms === null ? String(linked) : `${linked} / ${totalRooms}`, hint: 'Linked to a category', tone: 'neutral' },
    {
      label: 'Unlinked',
      value: unlinked === null ? '–' : String(unlinked),
      hint: unlinked ? 'Link them on the floor plan' : 'Every room is linked',
      tone: 'warning',
    },
    {
      label: 'No bed type',
      value: String(withoutBeds),
      hint: withoutBeds ? 'Add beds with Edit' : 'Every category has beds',
      tone: 'warning',
    },
  ];

  const move = async (index: number, direction: -1 | 1) => {
    const ids = ordered.map((room) => room.id);
    const target = index + direction;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy(true);
    try {
      await roomListingApi.setChartOrder(propertyId, ids);
      resource.refresh();
    } catch (err) {
      toast('Could not save the order', { detail: displayError(err), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pms-page">
      <PageHeader title="Room setup" subtitle="Set up your room categories, their order on the smart chart and the floors of the property" />

      {rooms.length > 0 ? <SummaryStrip label="Rooms in numbers" items={stats} /> : null}

      <CategoryOrderList
        rooms={ordered}
        busy={busy}
        loading={resource.loading}
        error={resource.error}
        canEdit={canEdit}
        onMove={(index, direction) => void move(index, direction)}
        onEdit={(room: RoomDetails) => setViewingId(room.id)}
      />

      {isServerProperty(propertyId) && <NotStoredNote />}
      <FloorsSection
        rooms={rooms}
        loading={resource.loading}
        floorInput={floorEditor.floorInput}
        onFloorInputChange={floorEditor.setFloorInput}
        plan={floorEditor.plan}
        onPlanChange={floorEditor.setPlan}
        loadError={floorEditor.loadError}
        dirty={floorEditor.dirty}
        saving={floorEditor.saving}
        canSave={canEdit}
        onSave={() => void floorEditor.save()}
        totalRooms={totalRooms}
      />
      <RoomCategoryDialog
        key={viewingId ?? 'closed'}
        propertyId={propertyId}
        room={viewing}
        rooms={rooms}
        canEdit={canEdit}
        onSaved={resource.refresh}
        onClose={() => setViewingId(null)}
      />
    </div>
  );
}
