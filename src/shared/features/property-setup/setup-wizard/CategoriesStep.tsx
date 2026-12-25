import * as Lucide from 'lucide-react';
import { FIELD, FIELD_INVALID, HEADING } from '../../../components/brand/brandStyles';
import { categoryTone } from '../categoryTones';
import { categoryIssues, newCategory } from './draft';
import type { CategoryDraft } from './draft';
import { Card, CardTitle } from '../../../components/ui/display';
import { Button, TextField } from '../../../components/ui/primitives';

const QUICK_ADD = ['Standard', 'Deluxe', 'Super Deluxe', 'Suite', 'Family', 'Executive'];

interface CategoriesStepProps {
  categories: CategoryDraft[];
  onChange: (next: CategoryDraft[]) => void;
  /** Only true once the user has tried to continue, so untouched rows do not show errors. */
  showErrors: boolean;
}

/** Step 2: name the room categories (Standard, Suite…). How many rooms each has is set on the floors in step 3. */
export function CategoriesStep({ categories, onChange, showErrors }: CategoriesStepProps) {
  const issues = categoryIssues(categories);
  const update = (id: string, patch: Partial<CategoryDraft>) => onChange(categories.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const add = (name = '') => onChange([...categories, newCategory({ name })]);
  const named = categories.filter((c) => c.name.trim()).length;

  return (
    <div className="flex flex-col gap-2">
      <Card>
        <CardTitle
          title="Your room categories"
          subtitle="Add each room type you offer. You assign rooms to them next"
          action={<span className="tnum text-label text-ink-secondary">{named} added</span>}
        />
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-2">
            {categories.map((c, i) => {
              const error = showErrors ? issues.rows[i] : '';
              return (
                <li key={c.id}>
                  <div className="flex items-center gap-2">
                    <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-control text-label font-semibold ${HEADING} ${categoryTone(i).tile}`}>{i + 1}</span>
                    <TextField
                      className={`min-w-0 flex-1 ${error ? FIELD_INVALID : FIELD}`}
                      value={c.name}
                      maxLength={100}
                      aria-label={`Category ${i + 1} name`}
                      placeholder="Category name, e.g. Deluxe"
                      onChange={(e) => update(c.id, { name: e.target.value })}
                    />
                    <Button variant="bare"
                      title="Remove category"
                      aria-label={`Remove ${c.name || `category ${i + 1}`}`}
                      disabled={categories.length === 1}
                      onClick={() => onChange(categories.filter((o) => o.id !== c.id))}
                      className="pms-icon-quiet"
                    >
                      <Lucide.Trash2 size={16} />
                    </Button>
                  </div>
                  {error && (
                    <p className="mt-1 pl-[38px] text-label font-medium text-danger-text" role="alert">
                      {error}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <Button
            onClick={() => add()}
            className="justify-center"
          >
            <Lucide.Plus size={16} aria-hidden="true" /> Add category
          </Button>
        </div>
      </Card>

      <Card>
        <CardTitle title="Quick add" subtitle="Common room types. Tap one to add it" />
        <div className="flex flex-wrap gap-2">
          {QUICK_ADD.map((name) => {
            const used = categories.some((c) => c.name.trim().toLowerCase() === name.toLowerCase());
            return (
              <Button
                key={name}
                disabled={used}
                onClick={() => {
                  // Fill the first empty row instead of stacking a blank one above the new category.
                  const blank = categories.find((c) => !c.name.trim());
                  if (blank) update(blank.id, { name });
                  else add(name);
                }}
              >
                <Lucide.Plus size={14} aria-hidden="true" /> {name}
              </Button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
