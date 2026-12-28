import type { PackageCategorySelection, RateOccupancy } from '../../../../../shared/services/rateManagementApi';
import { Button, Checkbox } from '../../../../../shared/components/ui/primitives';
import { EmptyNote } from '../../../../../shared/components/ui/ops';
import { FormSection, ToggleChip } from '../FormParts';
import { ALL_OCCUPANCIES, type PackageRoom } from './packageText';

type Selections = Record<string, PackageCategorySelection>;

const OCCUPANCY_TEXT: Record<RateOccupancy, string> = { Single: 'Single', Double: 'Double', 'Extra Person': 'Extra person', 'Extra Child': 'Extra child' };
const everything = (room: PackageRoom): PackageCategorySelection => ({ mealPlans: [...room.mealPlans], occupancies: [...ALL_OCCUPANCIES] });
const without = (selections: Selections, id: string): Selections => Object.fromEntries(Object.entries(selections).filter(([key]) => key !== id));
const flipped = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item]);

/** The room categories of the package, each with its meals and the guests it is sold for. */
export function PackageRooms({ rooms, loading, failed, selections, onChange, mealName, error }: {
  rooms: PackageRoom[]; loading: boolean; failed: string | null; selections: Selections; onChange: (next: Selections) => void; mealName: (code: string) => string; error?: string;
}) {
  const chosen = rooms.filter((room) => selections[room.id]).length;
  const all = rooms.length > 0 && chosen === rooms.length;
  // A room with nothing left to sell is out of the package.
  const change = (room: PackageRoom, next: PackageCategorySelection) =>
    onChange(next.occupancies.length === 0 || (room.mealPlans.length > 0 && next.mealPlans.length === 0) ? without(selections, room.id) : { ...selections, [room.id]: next });

  return (
    <FormSection
      title="Rooms and meals" error={error}
      action={rooms.length > 1 ? (
        <Button
          variant="secondary" type="button"
          onClick={() => onChange(rooms.reduce<Selections>((next, room) => (all ? without(next, room.id) : { ...next, [room.id]: next[room.id] ?? everything(room) }), selections))}
        >
          {all ? 'Clear all' : 'Choose all'}
        </Button>
      ) : undefined}
    >
      {failed ? <p role="alert" className="text-label text-danger-text">Could not load the room categories: {failed}</p>
        : loading ? <EmptyNote>Loading room categories…</EmptyNote>
          : rooms.length === 0 ? <EmptyNote>No room categories yet. Add them in Settings</EmptyNote> : (
            <ul className="divide-y divide-hairline border-t border-hairline">
              {rooms.map((room) => {
                const selection = selections[room.id];
                return (
                  <li key={room.id} className="py-2">
                    <Checkbox label={room.name} checked={Boolean(selection)} onChange={() => onChange(selection ? without(selections, room.id) : { ...selections, [room.id]: everything(room) })} />
                    {selection ? (
                      <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-[4rem_minmax(0,1fr)] sm:items-center">
                        {room.mealPlans.length > 0 ? (
                          <>
                            <span className="text-label text-ink-secondary">Meals</span>
                            <div role="group" aria-label={`Meals, ${room.name}`} className="flex flex-wrap gap-2">
                              {room.mealPlans.map((code) => (
                                <ToggleChip key={code} on={selection.mealPlans.includes(code)} onToggle={() => change(room, { ...selection, mealPlans: flipped(selection.mealPlans, code) })}>{mealName(code)}</ToggleChip>
                              ))}
                            </div>
                          </>
                        ) : null}
                        <span className="text-label text-ink-secondary">Guests</span>
                        <div role="group" aria-label={`Guests, ${room.name}`} className="flex flex-wrap gap-2">
                          {ALL_OCCUPANCIES.map((occupancy) => (
                            <ToggleChip key={occupancy} on={selection.occupancies.includes(occupancy)} onToggle={() => change(room, { ...selection, occupancies: flipped(selection.occupancies, occupancy) })}>{OCCUPANCY_TEXT[occupancy]}</ToggleChip>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
    </FormSection>
  );
}
