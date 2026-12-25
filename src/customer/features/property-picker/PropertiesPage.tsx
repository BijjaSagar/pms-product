import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { BrandShell } from '../../../shared/components/brand/BrandShell';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { EYEBROW, HEADING } from '../../../shared/components/brand/brandStyles';
import { roomListingApi } from '../../../shared/services/roomListingApi';
import type { PropertyDetails } from '../../../shared/services/propertyApi';
import { useApiResource } from '../../../shared/services/useApiResource';

const CHIP = 'inline-flex items-center gap-2 rounded-control bg-subtle px-2 py-1 text-label font-medium text-ink-secondary';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Cards load their own details, so a long list is shown a page at a time. */
const PAGE_SIZE = 12;
/** Below this many properties a search box is more clutter than help. */
const SEARCH_FROM = 7;

function PropertyCard({ property, onOpen }: { property: PropertyDetails; onOpen: () => void }) {
  // Categories are the property's room offerings, so they come from its rooms.
  const rooms = useApiResource(() => roomListingApi.list(property.id), [property.id]);
  const place = [property.city, property.state, property.country].filter(Boolean).join(', ');

  return (
    <Button variant="bare"
      onClick={onOpen}
      className={`pms-card pms-pad pms-card-hover flex h-full w-full cursor-pointer flex-col text-left ${property.isActive ? '' : 'opacity-70'}`}
    >
      <span className="font-mono text-label text-ink-secondary">{property.code}</span>
      <span className={`mt-1 block text-disp2 font-semibold leading-snug text-ink ${HEADING}`}>{property.name}</span>
      <span className="mt-1 flex items-center gap-2 text-label text-ink-secondary">
        <Lucide.MapPin size={14} className="flex-none" aria-hidden="true" />
        <span className="truncate">{place}</span>
      </span>
      <span className="mt-2 flex flex-wrap gap-2">
        <span className={CHIP}>
          <Lucide.Layers size={14} aria-hidden="true" /> {plural(property.numberOfFloors ?? 0, 'floor')}
        </span>
        <span className={CHIP}>
          <Lucide.BedDouble size={14} aria-hidden="true" /> {plural(property.totalRooms ?? 0, 'room')}
        </span>
        {rooms.data && <span className={CHIP}>{plural(rooms.data.length, 'category', 'categories')}</span>}
        {!property.isActive && <span className={`${CHIP} !bg-warning-bg !text-warning-text`}>Inactive</span>}
      </span>
    </Button>
  );
}

interface PropertiesPageProps {
  properties: PropertyDetails[];
  onOpen: (propertyId: string) => void;
  onSignOut: () => void;
}

/** Choose a property: the properties a STAFF user is assigned to, as cards. */
export function PropertiesPage({ properties, onOpen, onSignOut }: PropertiesPageProps) {
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? properties.filter((p) => [p.name, p.code, p.city, p.state ?? '', p.country].some((value) => value.toLowerCase().includes(needle)))
    : properties;
  const visible = matches.slice(0, shown);

  return (
    <BrandShell>
      <div className="flex flex-none flex-wrap items-end justify-between gap-2">
        <div>
          <p className={EYEBROW}>Your properties</p>
          <h1 className={`mt-2 text-disp1 font-semibold leading-tight text-ink ${HEADING}`}>Choose a property</h1>
          <p className="mt-1 text-body text-ink-secondary">Pick where you&apos;d like to work today.</p>
        </div>
        <Button variant="ghost" icon={<Lucide.LogOut size={16} />} onClick={onSignOut}>
          Sign out
        </Button>
      </div>

      {properties.length >= SEARCH_FROM && (
        <div className="relative mt-2 max-w-sm flex-none">
          <TextField icon={<Lucide.Search size={16} aria-hidden="true" />}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE_SIZE);
            }}
            placeholder="Search by name, code or city"
            aria-label="Search properties"
            
          />
        </div>
      )}

      <ul className="mt-2 grid grid-cols-1 content-start gap-3 sm:grid-cols-2 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:overflow-y-auto lg:p-1">
        {visible.map((p) => (
          <li key={p.id}>
            <PropertyCard property={p} onOpen={() => onOpen(p.id)} />
          </li>
        ))}
        {matches.length === 0 && <li className="col-span-full text-body text-ink-secondary">No property matches &ldquo;{query.trim()}&rdquo;.</li>}
      </ul>

      {matches.length > visible.length && (
        <div className="mt-2 flex flex-none items-center gap-2 text-label text-ink-secondary">
          <span>
            Showing {visible.length} of {matches.length}
          </span>
          <Button variant="ghost" onClick={() => setShown((n) => n + PAGE_SIZE)}>
            Show more
          </Button>
        </div>
      )}
    </BrandShell>
  );
}
