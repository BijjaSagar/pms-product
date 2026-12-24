import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { roomListingApi } from '../../../../shared/services/roomListingApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { SelectField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { Card } from '../../../../shared/components/ui/display';
import { bedSummary } from './bedSummary';

/** The "Category" dropdown of the rooms of a property; `children` gets the chosen room id. */
export function RoomPicker({ propertyId, children }: { propertyId: string; children: (roomId: string) => ReactNode }) {
  const roomsResource = useApiResource(useCallback(() => roomListingApi.list(propertyId), [propertyId]));
  const rooms = roomsResource.data ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  // Until one is picked, the first room is shown.
  const roomId = chosen && rooms.some((room) => room.id === chosen) ? chosen : (rooms[0]?.id ?? null);
  const current = rooms.find((room) => room.id === roomId);

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
          <Lucide.BedDouble size={16} className="hidden flex-none sm:block text-ink-secondary" aria-hidden="true" />
          <div className="w-full sm:max-w-sm">
            <Field label="Editing category">
              <SelectField value={roomId ?? ''} onChange={(e) => setChosen(e.target.value)} disabled={rooms.length === 0}>
                {rooms.length === 0 ? (
                  <option value="">{roomsResource.error ?? (roomsResource.loading ? 'Loading rooms…' : 'No rooms yet')}</option>
                ) : (
                  rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))
                )}
              </SelectField>
            </Field>
          </div>
          {current ? (
            <p className="text-label text-ink-secondary sm:pb-2">
              {bedSummary(current)} · {current.roomCount} {current.roomCount === 1 ? 'room' : 'rooms'}. Changes apply to this category only.
            </p>
          ) : null}
        </div>
      </Card>

      {roomId ? children(roomId) : null}
    </div>
  );
}
