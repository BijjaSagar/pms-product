import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button, IconButton } from '../shared/components/ui/primitives';
import { usePos } from './posContext';
import type { Named } from './posData';
import { Empty, PosPage } from './PosPage';
import { NameDialog, RemoveDialog } from './PosSetupDialogs';

/** The menu's categories: added once here, then picked for every item. */
export function PosCategoriesPage() {
  const { categories, menu, loaded } = usePos();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Named | null>(null);
  const [removing, setRemoving] = useState<Named | null>(null);

  return (
    <PosPage
      icon={Lucide.Tags}
      title="Menu categories"
      subtitle="Add each category once, then pick it when adding menu items"
      action={
        <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setAdding(true)}>
          Add category
        </Button>
      }
    >
      {categories.length === 0 &&
        (loaded ? (
          <Empty icon={Lucide.Tags} title="No categories yet" hint="Add the first one, such as Starters or Drinks. Menu items are grouped by it." />
        ) : (
          <p className="py-8 text-center text-label text-ink-secondary">Loading the categories…</p>
        ))}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((category) => {
          const items = menu.filter((item) => item.category === category.name).length;
          return (
            <li key={category.id} className="pms-card flex min-w-0 items-center gap-3 p-4">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-title font-semibold text-ink">{category.name}</span>
                <span className="text-label text-ink-secondary">
                  {items} {items === 1 ? 'item' : 'items'}
                </span>
              </span>
              <IconButton title={`Rename ${category.name}`} aria-label={`Rename ${category.name}`} onClick={() => setRenaming(category)}>
                <Lucide.Pencil size={16} />
              </IconButton>
              <IconButton
                title={items ? 'Menu items still use it' : `Remove ${category.name}`}
                aria-label={`Remove ${category.name}`}
                disabled={items > 0}
                className="disabled:opacity-40"
                onClick={() => setRemoving(category)}
              >
                <Lucide.Trash2 size={16} />
              </IconButton>
            </li>
          );
        })}
      </ul>
      {adding && <NameDialog list="categories" what="Category" title="Add a category" label="Category name" placeholder="Starters" onClose={() => setAdding(false)} />}
      {renaming && (
        <NameDialog list="categories" what="Category" title={`Rename ${renaming.name}`} label="Category name" placeholder="Starters" entry={renaming} onClose={() => setRenaming(null)} />
      )}
      {removing && <RemoveDialog list="categories" entry={removing} what="category" onClose={() => setRemoving(null)} />}
    </PosPage>
  );
}
