import * as Lucide from 'lucide-react';
import { FilterToolbar } from '../../../shared/components/ui/FilterToolbar';
import { SelectField, TextField } from '../../../shared/components/ui/primitives';
import { store } from '../../../shared/mocks/store';
import { DateRangePicker } from './DateRangePicker';
import { RESERVATION_STATUS_FILTERS } from './reservationStatusFilters';
import {
  RESERVATION_SOURCES,
  countActiveFilters,
  type ReservationFilters,
} from './reservationFilters';

export function ReservationFilterBar({
  filters,
  onChange,
  onClear,
}: {
  filters: ReservationFilters;
  onChange: (patch: Partial<ReservationFilters>) => void;
  onClear: () => void;
}) {
  // The property's own rooms (Rooms table), loaded into the store at sign-in.
  const roomTypeNames = store.roomTypes().map((t) => t.name);
  return (
    <FilterToolbar
      ariaLabel="Reservation filters"
      onClear={onClear}
      clearDisabled={countActiveFilters(filters) === 0}
    >
      <div className="relative col-span-2 min-w-0 sm:w-56">
        <TextField icon={<Lucide.Search size={16} aria-hidden="true" />}
          type="search"
          value={filters.q}
          onChange={(e) => onChange({ q: e.target.value })}
          placeholder="Guest, booking or room"
          aria-label="Search reservations"
          
        />
      </div>

      <div className="col-span-2 min-w-0 sm:w-52">
        <DateRangePicker from={filters.from} to={filters.to} onChange={(range) => onChange(range)} />
      </div>

      <div className="min-w-0 sm:w-36">
        <SelectField value={filters.status} onChange={(e) => onChange({ status: e.target.value })} aria-label="Filter by status">
          <option value="All">All statuses</option>
          {RESERVATION_STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="min-w-0 sm:w-40">
        <SelectField value={filters.roomType} onChange={(e) => onChange({ roomType: e.target.value })} aria-label="Filter by room">
          <option value="All">All rooms</option>
          {roomTypeNames.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="col-span-2 min-w-0 sm:w-32">
        <SelectField value={filters.source} onChange={(e) => onChange({ source: e.target.value })} aria-label="Filter by booking source">
          <option value="All">All sources</option>
          {RESERVATION_SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </SelectField>
      </div>
    </FilterToolbar>
  );
}
