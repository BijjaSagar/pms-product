import type { ReactNode } from 'react';
import { EYEBROW, HEADING } from '../../../components/brand/brandStyles';
import type { CategoryDraft, PropertyDraft } from './draft';

/** What has been filled in so far, beside the steps. */

const STATUS = {
  draft: { label: 'Draft', tone: 'border-border bg-subtle text-ink-secondary' },
  ready: { label: 'Ready to submit', tone: 'border-primary/30 bg-primary/10 text-primary' },
} as const;

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 text-label">
      <dt className="flex-none text-ink-secondary">{label}</dt>
      <span aria-hidden="true" className="min-w-3 flex-1 border-b border-dotted border-hairline" />
      <dd className="tnum min-w-0 truncate text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-hairline px-3 py-2 last:border-b-0">
      <h3 className={`${EYEBROW}`}>{title}</h3>
      <dl className="mt-1 flex flex-col gap-1">{children}</dl>
    </section>
  );
}

interface PropertyFolioProps {
  steps: string[];
  status: keyof typeof STATUS;
  property: PropertyDraft;
  categories: CategoryDraft[];
  placed: number;
  /** Steps finished so far, out of `steps.length`. */
  completed: number;
}

/** The receipt-style summary on the left: it fills in as the person moves through the steps. */
export function PropertyFolio({ steps, status, property, categories, placed, completed }: PropertyFolioProps) {
  const named = categories.filter((c) => c.name.trim()).map((c) => c.name.trim());
  const location = [property.city.trim(), property.state.trim()].filter(Boolean).join(', ');
  const none = <span className="font-normal text-ink-secondary">—</span>;

  return (
    <aside aria-label="Property folio" className={`hidden w-[300px] flex-none overflow-hidden border-r border-border bg-page p-3 lg:block xl:w-[320px] [@media(max-height:760px)]:p-2`}>
      <div className="overflow-hidden rounded-card border border-hairline bg-surface">
        <header className="border-b border-hairline px-3 pb-2 pt-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-label font-medium text-ink-secondary">Property folio</p>
              <p className="tnum mt-0.5 truncate text-label text-ink-secondary">No. {(property.code || 'NEW') + '-' + String(property.rooms).padStart(3, '0')}</p>
            </div>
            <span className={`flex-none rounded-control border px-2 py-0.5 text-label font-medium ${STATUS[status].tone}`}>{STATUS[status].label}</span>
          </div>
          <p className={`mt-1 truncate text-title font-medium leading-tight text-ink ${HEADING}`}>{property.name.trim() || 'Your property'}</p>
          <p className="mt-0.5 truncate text-label text-ink-secondary">{location || 'Location not set'}</p>
        </header>

        <Group title="Property">
          <Row label="Abbreviation" value={property.code || none} />
          <Row label="Country" value={property.country || none} />
          <Row label="Currency" value={property.currency || none} />
        </Group>

        <Group title="Structure">
          <Row label="Floors" value={property.floors} />
          <Row label="Rooms" value={placed > 0 ? `${placed} / ${property.rooms}` : property.rooms} />
          <Row label="Categories" value={named.length || none} />
          {named.length > 0 && <p className="truncate text-right text-label text-ink-secondary [@media(max-height:700px)]:hidden">{named.join(' · ')}</p>}
        </Group>

        <footer className={`border-t border-hairline px-3 py-2`}>
          <div className="flex items-baseline justify-between">
            <p className="text-label font-medium text-ink">Setup complete</p>
            <p className={`tnum text-title font-medium text-primary ${HEADING}`}>
              {completed} / {steps.length}
            </p>
          </div>
          <div className="mt-1 flex gap-2" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={completed} aria-label="Setup progress">
            {steps.map((title, i) => (
              <span key={title} className={`h-1.5 flex-1 rounded-full ${i < completed ? 'bg-primary/65' : 'bg-border/70'}`} />
            ))}
          </div>
        </footer>
      </div>
    </aside>
  );
}
