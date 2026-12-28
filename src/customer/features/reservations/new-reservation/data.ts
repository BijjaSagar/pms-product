import { store } from '../../../../shared/mocks/store';
import type { RoomCategoryOption } from './types';

/** The property's bookable room types (active, with at least one bookable room), from the store's inventory. */
export function roomCategoriesFromStore(): RoomCategoryOption[] {
  const bookable = new Set(
    store
      .rooms()
      .filter((room) => room.isActive)
      .map((room) => room.roomTypeId),
  );
  return store
    .roomTypes()
    .filter((type) => type.isActive && bookable.has(type.id))
    .map((type) => ({
      id: type.id,
      name: type.name,
      baseRate: Number(type.baseRate),
      maxAdults: type.maxAdults,
      maxChildren: type.maxChildren,
      desc: type.description ?? '',
    }));
}

/** Stands in for a room type while a property has none, so the form can still render. */
export const NO_ROOM_CATEGORY: RoomCategoryOption = {
  id: '',
  name: 'No room types',
  baseRate: 0,
  maxAdults: 2,
  maxChildren: 0,
  desc: '',
};

/** The price of the day, from the rate planner. */
export const DAY_PRICE = 'Best Available Rates';

/**
 * What staff know a payment by. Payments are only ever added to the end of a booking's list, so a payment's place in it,
 * from 1, never changes.
 */
export const paymentIdOf = (bookingCode: string, place: number): string => `${bookingCode}P${place}`;
