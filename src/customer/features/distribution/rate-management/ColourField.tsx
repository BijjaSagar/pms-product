import { Field } from '../../../../shared/components/ui/controls';
import { Button } from '../../../../shared/components/ui/primitives';
import { PLAN_COLORS } from './data';

/** The colour a plan or package has on the rate planner: one of the ready ones, or any other. */
export function ColourField({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <Field label="Colour on the rate planner">
      <div className="flex min-h-(--control-h) flex-wrap items-center gap-2">
        {PLAN_COLORS.map((color) => (
          <Button
            key={color.value} variant="bare" type="button" aria-label={color.name} aria-pressed={value.toLowerCase() === color.value} onClick={() => onChange(color.value)}
            className={`h-6 w-6 flex-none cursor-pointer rounded-full ${value.toLowerCase() === color.value ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`} style={{ background: color.value }}
          />
        ))}
        <input type="color" aria-label="Another colour" title="Another colour" value={value} onChange={(event) => onChange(event.target.value)} className="h-6 w-9 cursor-pointer rounded-control border border-border bg-surface p-0.5" />
      </div>
    </Field>
  );
}
