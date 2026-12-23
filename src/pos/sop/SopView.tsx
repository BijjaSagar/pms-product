import * as Lucide from 'lucide-react';
import { Modal } from '../../shared/components/ui/overlays';
import { Button } from '../../shared/components/ui/primitives';
import type { DishSop } from '../../shared/services/posSopApi';
import { qtyText } from '../stockUnits';

/** How one dish is made, large enough to read at the stove. */
export function SopDialog({ name, sop, onClose, onEdit }: { name: string; sop: DishSop; onClose: () => void; onEdit?: () => void }) {
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={name}
      subtitle={[`For one portion`, sop.prepMinutes ? `${sop.prepMinutes} minutes` : '', `last changed by ${sop.updatedBy}`].filter(Boolean).join(' · ')}
      footer={
        <>
          {onEdit && (
            <Button className="mr-auto" icon={<Lucide.Pencil size={14} />} onClick={onEdit}>
              Edit
            </Button>
          )}
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5 py-2 sm:grid-cols-[2fr_3fr]">
        {sop.ingredients.length > 0 && (
          <section aria-label="Ingredients">
            <h3 className="mb-2 text-title font-bold text-ink">Ingredients</h3>
            <ul className="divide-y divide-divider text-body">
              {sop.ingredients.map((line) => (
                <li key={line.stockItemId} className="flex justify-between gap-3 py-1.5 text-ink">
                  {line.name} <span className="tnum whitespace-nowrap font-semibold">{qtyText(line.qty, line.unit)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {sop.steps.length > 0 && (
          <section aria-label="Steps">
            <h3 className="mb-2 text-title font-bold text-ink">Steps</h3>
            <ol className="flex flex-col gap-2.5 text-body text-ink">
              {sop.steps.map((step, index) => (
                <li key={index} className="flex gap-2.5">
                  <span className="tnum flex h-6 w-6 flex-none items-center justify-center rounded-full bg-primary/10 text-label font-bold text-primary">{index + 1}</span>
                  <span className="min-w-0 break-words">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {sop.notes && (
          <p className="whitespace-pre-line break-words rounded-xl border border-warning-border bg-warning-bg px-3 py-2.5 text-body text-warning-text sm:col-span-2">{sop.notes}</p>
        )}
      </div>
    </Modal>
  );
}
