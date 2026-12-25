import { useCallback, useMemo, type ReactNode } from 'react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { store } from '../../../shared/mocks/store';
import { Button } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { roomInventoryApi } from '../../../shared/services/inventoryApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { InventoryContext } from './inventoryContext';
import { Card } from '../../../shared/components/ui/display';

/**
 * Loads the active property's rooms (its floor plan, with the room, room type and rate each box
 * stands for) and puts them into the app's data store, so every screen sees the same rooms. Nothing
 * renders until the first load succeeds; after that `refresh` keeps the screens mounted.
 */
export function InventoryProvider({ propertyId, children }: { propertyId: string; children: ReactNode }) {
  // A department without the Rooms area (the POS, say) has no inventory to load and must still get in.
  const seesRooms = useAuth().me?.permissions.includes('room.read') ?? false;
  const load = useCallback(
    () => (seesRooms ? roomInventoryApi.get(propertyId) : Promise.resolve({ listings: [], rooms: [] })),
    [propertyId, seesRooms],
  );
  const initial = useApiResource(async () => {
    store.hydrateInventory(await load());
    return true;
  }, [propertyId]);

  const refresh = useCallback(async () => {
    try {
      store.hydrateInventory(await load());
    } catch (error) {
      toast('Could not refresh rooms', { detail: displayError(error), tone: 'danger' });
    }
  }, [load]);

  const value = useMemo(() => ({ refresh }), [refresh]);

  if (initial.error) {
    return (
      <main className="flex h-dvh items-center justify-center px-3 bg-page text-ink">
        <Card className="w-full max-w-[480px]">
          <h1 className="pms-section-title">Could not load rooms</h1>
          <p className="pms-helper mt-1">{initial.error}</p>
          <Button variant="primary" className="mt-2" onClick={initial.refresh}>
            Try again
          </Button>
        </Card>
      </main>
    );
  }

  if (initial.data === null) {
    return (
      <main className="flex h-dvh items-center justify-center bg-page text-ink">
        <div className="w-full max-w-md px-3"><CardSkeleton lines={4} label="Loading rooms" /></div>
      </main>
    );
  }

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
}
