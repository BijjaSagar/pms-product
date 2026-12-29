import { Button, NumberInput, SelectField } from '../../../../shared/components/ui/primitives';
import * as Lucide from 'lucide-react';
import type { AvailabilityRow } from '../../../../shared/services/inventoryApi';
import { DAY_PRICE } from './data';
import type { RoomCategoryOption, RoomRequirement } from './types';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { Field } from '../../../../shared/components/ui/controls';
import { BrandStepper } from '../../../../shared/components/brand/BrandControls';
import { RoomTag } from '../../../../shared/components/ui/RoomTag';
import { formatINR } from '../../../../shared/utils/currency';
import { plural } from '../../front-desk/deskText';

/** The most of any kind of guest a room takes when its type sets no limit. */
const MOST_GUESTS = 10;

interface Props {
  requirements: RoomRequirement[];
  roomTypes: RoomCategoryOption[];
  availableRoomsByType: Record<string, AvailabilityRow[]>;
  allRoomsByType: Record<string, { id: string; roomNumber: string; status: string }[]>;
  samePlanAllRooms: boolean;
  /** Meal plans ticked for a category in Room Setup; none hides the field. */
  mealPlanChoicesFor: (roomTypeId: string) => { code: string; label: string }[];
  /** Edit mode: occupancy, category and rate are fixed once booked; only the room number can move. */
  locked: boolean;
  overridePrice: boolean;
  roomCharges: number;
  roomTax: number;
  totalRooms: number;
  nights: number;
  onOverridePriceChange: (enabled: boolean) => void;
  onRemoveRoom: (id: string) => void;
  onUpdateRoom: (id: string, updates: Partial<RoomRequirement>) => void;
  onOverrideRoomTotalChange: (total: number) => void;
}

export function RoomRequirementsSection({
  requirements,
  roomTypes,
  availableRoomsByType,
  allRoomsByType,
  samePlanAllRooms,
  mealPlanChoicesFor,
  locked,
  overridePrice,
  roomCharges,
  roomTax,
  totalRooms,
  nights,
  onOverridePriceChange,
  onRemoveRoom,
  onUpdateRoom,
  onOverrideRoomTotalChange,
}: Props) {
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle
        title="Room requirements and allocation"
        action={locked ? undefined : (
          <Button variant="secondary" aria-pressed={overridePrice} onClick={() => onOverridePriceChange(!overridePrice)} className={overridePrice ? '!border-warning-border !bg-warning-bg !text-warning-text' : ''} icon={<Lucide.Tag size={16} aria-hidden="true" />}>
            Override price
          </Button>
        )}
      />

      <div className="flex flex-col gap-3">
        {requirements.map((room) => {
          const roomType = roomTypes.find((item) => item.id === room.roomTypeId);
          const available = availableRoomsByType[room.roomTypeId] ?? [];
          const selectedElsewhere = new Set(requirements.filter((item) => item.id !== room.id && item.roomNo).map((item) => item.roomNo));
          const freeRoomNumbers = new Set(available.map((option) => option.roomNumber));
          const roomChoices = (allRoomsByType[room.roomTypeId] ?? []).filter((option) => !selectedElsewhere.has(option.roomNumber));

          return (
            <article key={room.id} className="pms-panel flex flex-col gap-3" aria-label={`Room ${room.roomIndex}`}>
              <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
                <h3 className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">
                  Room {room.roomIndex}, {room.category || roomType?.name || ''}
                  {room.roomNo ? <RoomTag>{room.roomNo}</RoomTag> : null}
                </h3>
                <div className="flex items-center gap-2">
                  {room.rate > 0 || overridePrice
                    ? <span className="tnum text-body font-semibold text-ink">{formatINR(room.rate)} <span className="font-normal text-ink-secondary">a night</span></span>
                    : <span className="text-label font-medium text-warning-text">No price set for these dates and this meal plan</span>}
                  {!locked && requirements.length > 1 && (
                    <Button variant="bare" onClick={() => onRemoveRoom(room.id)} className="pms-icon-quiet !h-6 !w-6 hover:!bg-danger-bg hover:!text-danger-text" title={`Remove room ${room.roomIndex}`} aria-label={`Remove room ${room.roomIndex}`}>
                      <Lucide.Trash2 size={16} />
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2 @2xl:grid-cols-4">
                {([
                  { field: 'adults', label: 'Adults', min: 1, max: roomType?.maxAdults },
                  { field: 'children', label: 'Children', min: 0, max: roomType?.maxChildren },
                  { field: 'infant', label: 'Infants', min: 0, max: undefined },
                ] as const).map(({ field, label, min, max }) => (
                  <Field key={field} label={label}>
                    <BrandStepper label={`${label}, room ${room.roomIndex}`} min={min} max={locked ? room[field] : max ?? MOST_GUESTS} value={room[field]} onChange={(count) => onUpdateRoom(room.id, { [field]: count })} />
                  </Field>
                ))}
                <Field label="Room number">
                  <SelectField value={room.roomNo} onChange={(event) => {
                    const option = roomChoices.find((item) => item.roomNumber === event.target.value);
                    onUpdateRoom(room.id, { roomNo: event.target.value, roomId: option?.id ?? null });
                  }}>
                    <option value="">Auto</option>
                    {roomChoices.map((option) => (
                      <option key={option.id} value={option.roomNumber} disabled={!freeRoomNumbers.has(option.roomNumber)}>
                        {option.roomNumber}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              </div>

              {!samePlanAllRooms && (
                <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2">
                  <Field label="Rate plan">
                    <SelectField value={room.ratePlan} onChange={(event) => onUpdateRoom(room.id, { ratePlan: event.target.value })}>
                      {/* Another plan is sold for the whole booking, with its own terms, so a room alone cannot have one. */}
                      {[...new Set([DAY_PRICE, room.ratePlan])].map((plan) => <option key={plan} value={plan}>{plan}</option>)}
                    </SelectField>
                  </Field>
                  {mealPlanChoicesFor(room.roomTypeId).length > 0 && (
                    <Field label="Meal plan">
                      <SelectField value={room.mealPlan} onChange={(event) => onUpdateRoom(room.id, { mealPlan: event.target.value })}>
                        {mealPlanChoicesFor(room.roomTypeId).map((plan) => <option key={plan.code} value={plan.code}>{plan.label}</option>)}
                      </SelectField>
                    </Field>
                  )}
                </div>
              )}

              {!locked && room.roomNo && !freeRoomNumbers.has(room.roomNo) && <p className="text-label font-medium text-warning-text" role="status">Room {room.roomNo} is no longer available for these dates</p>}
            </article>
          );
        })}
      </div>

      <div className="pms-panel pms-panel-sunken grid items-center gap-x-6 gap-y-2 !py-2 text-body text-ink-secondary @2xl:grid-cols-3">
        <div className="flex min-h-(--control-h) items-center justify-between gap-2">
          <span>Total rooms</span>
          <span className="tnum text-right font-medium text-ink">{plural(totalRooms, 'room')} · {plural(nights, 'night')}</span>
        </div>
        <div className="flex min-h-(--control-h) items-center justify-between gap-2">
          <label htmlFor="room-total">Room total</label>
          <NumberInput
            id="room-total"
            min={0}
            step="0.01"
            value={roomCharges}
            readOnly={!overridePrice}
            onChange={onOverrideRoomTotalChange}
            icon={<span aria-hidden="true">₹</span>}
            className={`w-28 text-right ${overridePrice ? '!border-warning-border !bg-warning-bg' : ''}`}
          />
        </div>
        <div className="flex min-h-(--control-h) items-center justify-between gap-2">
          <span>Tax on rooms</span>
          <span className="tnum text-right font-medium text-ink">{formatINR(roomTax)}</span>
        </div>
      </div>
    </Card>
  );
}
