import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { TextField } from '../../../../shared/components/ui/primitives';
import { CardSkeleton } from '../../../../shared/components/feedback/Skeleton';
import { ToggleRow } from './SettingsKit';
import { EmptyNote, FilterChips } from '../../../../shared/components/ui/ops';

export interface AmenityItem {
  code: string;
  name: string;
  /** Optional group heading, such as "Safety". Items without one are listed together. */
  group?: string;
  active: boolean;
}

type Filter = 'all' | 'on' | 'off';

/**
 * A searchable checklist of amenities: filter by what is on or off, grouped when the items have a group,
 * one toggle per amenity. Used by both the property and the category amenity screens.
 */
export function AmenityChecklist({
  items,
  loading,
  error,
  disabled,
  onToggle,
  noun = 'amenities',
  onLabel = 'Offered',
  offLabel = 'Not offered',
}: {
  /** Null until the first load finishes. */
  items: AmenityItem[] | null;
  loading: boolean;
  error: string | null;
  disabled: boolean;
  onToggle: (code: string, next: boolean) => void;
  /** What the items are called in labels, for example "fields". */
  noun?: string;
  /** Wording for the on and off states, for example "Shown" and "Hidden". */
  onLabel?: string;
  offLabel?: string;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  if (!items) {
    return loading && !error ? (
      <CardSkeleton lines={5} label={`Loading ${noun}`} />
    ) : (
      <p role="alert" className="py-2 text-center text-label text-danger-text">
        {error ?? 'Nothing to show.'}
      </p>
    );
  }

  const onCount = items.filter((i) => i.active).length;
  const needle = query.trim().toLowerCase();
  const visible = items.filter(
    (i) => (filter === 'all' || (filter === 'on') === i.active) && (!needle || i.name.toLowerCase().includes(needle)),
  );

  // Keep the order the amenities came in, grouped by heading.
  const groups = new Map<string, AmenityItem[]>();
  for (const item of visible) {
    const key = item.group ?? '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <TextField icon={<Lucide.Search size={16} aria-hidden="true" />}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${noun}`}
            aria-label={`Search ${noun}`}
            
          />
        </div>
        <FilterChips
          label={`Show ${noun}`}
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'All', count: items.length },
            { id: 'on', label: onLabel, count: onCount },
            { id: 'off', label: offLabel, count: items.length - onCount },
          ]}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyNote>{items.length === 0 ? `No ${noun} to show` : 'Nothing matches your search'}</EmptyNote>
      ) : (
        [...groups.entries()].map(([group, list]) => (
          <section key={group || 'all'} aria-label={group || noun}>
            {group ? (
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h3 className="text-label font-semibold text-ink-secondary">{group}</h3>
                <span className="text-label text-ink-secondary tnum">
                  {list.filter((i) => i.active).length} of {list.length} {onLabel.toLowerCase()}
                </span>
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {list.map((item) => (
                <ToggleRow
                  key={item.code}
                  label={item.name}
                  checked={item.active}
                  disabled={disabled}
                  onChange={(next) => onToggle(item.code, next)}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
