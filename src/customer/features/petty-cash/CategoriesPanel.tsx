import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle } from '../../../shared/components/ui/display';
import { PromptDialog } from '../../../shared/components/ui/overlays';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { Category } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { toast } from '../../../shared/utils/toast';

/** The expense categories. A switched-off one can no longer be chosen, but stays on the expenses already made. */
export function CategoriesPanel({ propertyId, categories, onChanged }: { propertyId: string; categories: Category[]; onChanged: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Category | null>(null);

  const run = async (label: string, work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      await work();
      toast(label, { tone: 'success' });
      onChanged();
      return true;
    } catch (cause) {
      toast('That did not work', { detail: displayError(cause), tone: 'danger' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle title="Expense categories" subtitle="What expenses are filed under. Switched-off ones stay on old expenses." icon={Lucide.Tags} />
      <ul className="mt-3 flex flex-col">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 border-b border-border py-2 last:border-b-0">
            <span className={`min-w-0 truncate text-label font-medium ${c.isActive ? 'text-ink' : 'text-ink-muted line-through'}`}>{c.name}</span>
            <span className="flex flex-none gap-3">
              <Button variant="link" disabled={busy} onClick={() => setRenaming(c)}>Rename</Button>
              <Button
                variant="link"
                disabled={busy}
                onClick={() => void run(c.isActive ? `${c.name} switched off` : `${c.name} switched on`, () => pettyCashApi.updateCategory(propertyId, c.id, { isActive: !c.isActive }))}
              >
                {c.isActive ? 'Switch off' : 'Switch on'}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const value = name.trim();
          if (value) void run(`${value} added`, () => pettyCashApi.addCategory(propertyId, value)).then((ok) => { if (ok) setName(''); });
        }}
      >
        <TextField value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category" className="flex-1" />
        <Button variant="secondary" type="submit" disabled={busy || !name.trim()} icon={<Lucide.Plus size={14} />}>Add</Button>
      </form>
      <PromptDialog
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        defaultValue={renaming?.name ?? ''}
        onSubmit={async (value) => {
          const category = renaming;
          if (!category || !value.trim() || value.trim() === category.name) return setRenaming(null);
          setRenaming(null);
          await run('Category renamed', () => pettyCashApi.updateCategory(propertyId, category.id, { name: value.trim() }));
        }}
        title="Rename category"
        label="Name"
        confirmLabel="Rename"
      />
    </Card>
  );
}
