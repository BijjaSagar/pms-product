import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, TableContainer } from '../../shared/components/ui/display';
import { FilterChips } from '../../shared/components/ui/ops';
import { Button, IconButton, TextField } from '../../shared/components/ui/primitives';
import { SummaryStrip } from '../../shared/components/ui/SummaryStrip';
import type { StockItem } from '../../shared/services/posStockApi';
import { formatCurrency } from '../../shared/utils/currency';
import { usePos } from '../posContext';
import { Empty } from '../PosPage';
import { qtyText } from '../stockUnits';
import { levelAt, stateOf, type StockState } from './stockState';
import { MoveDialog, StockItemDialog } from './PosStockDialogs';

type Show = 'all' | 'low' | 'uncounted' | 'archive';

const TABLE = 'pms-table w-full [&_th]:px-3 [&_th]:py-2.5 [&_td]:px-3 [&_td]:py-2.5';

function StateBadge({ state }: { state: StockState }) {
  if (state === 'uncounted') return <Badge tone="neutral" size="sm">Not kept here</Badge>;
  if (state === 'short') return <Badge tone="danger" size="sm">Count needed</Badge>;
  if (state === 'out') return <Badge tone="danger" size="sm">Out</Badge>;
  if (state === 'low') return <Badge tone="warning" size="sm">Low</Badge>;
  return <Badge tone="success" size="sm">In stock</Badge>;
}

export function PosStockTab({ propertyId, outletId, items, reload }: { propertyId: string; outletId: string; items: StockItem[]; reload: () => void }) {
  const { outlets } = usePos();
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<Show>('all');
  // undefined: closed; null: a new item.
  const [editing, setEditing] = useState<StockItem | null | undefined>(undefined);
  const [moving, setMoving] = useState<{ item: StockItem; how: 'waste' | 'transfer' } | null>(null);

  const kept = items.filter((item) => item.active);
  const low = kept.filter((item) => ['low', 'out', 'short'].includes(stateOf(item, outletId)));
  const uncounted = kept.filter((item) => stateOf(item, outletId) === 'uncounted');
  const archive = items.filter((item) => !item.active);
  const worth = kept.reduce((sum, item) => sum + Math.max(0, levelAt(item, outletId)?.qty ?? 0) * Number(item.cost), 0);
  const wanted = search.trim().toLowerCase();
  const shown = { all: kept, low, uncounted, archive }[show].filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(wanted));

  return (
    <>
      <SummaryStrip
        label="Stock of the outlet"
        columns="md:grid-cols-4"
        items={[
          { label: 'Kept here', value: String(kept.length - uncounted.length), hint: `of ${kept.length} items`, icon: Lucide.Package, tone: 'primary' },
          { label: 'Stock value', value: formatCurrency(worth), hint: 'At the last price paid', icon: Lucide.IndianRupee, tone: 'success' },
          { label: 'Low stock', value: String(low.length), hint: 'At or below the level set', icon: Lucide.TriangleAlert, tone: 'warning' },
          { label: 'Run out', value: String(low.filter((item) => stateOf(item, outletId) !== 'low').length), hint: 'Nothing left', icon: Lucide.PackageX, tone: 'danger' },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { id: 'all', label: 'All', count: kept.length },
            { id: 'low', label: 'Low stock', count: low.length },
            { id: 'uncounted', label: 'Not kept here', count: uncounted.length },
            ...(archive.length ? [{ id: 'archive' as const, label: 'Archive', count: archive.length }] : []),
          ]}
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <TextField className="w-full sm:w-56" aria-label="Search stock" placeholder="Search stock" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setEditing(null)}>
            Add stock item
          </Button>
        </div>
      </div>
      {shown.length === 0 ? (
        items.length === 0 ? (
          <Empty icon={Lucide.Package} title="No stock items yet" hint="Add what the kitchen and bar keep, such as Paneer in kilograms. Then count it, or receive a purchase." />
        ) : (
          <Empty icon={Lucide.Search} title="Nothing to show" hint="No stock item fits what you chose." />
        )
      ) : (
        <TableContainer>
          <table className={TABLE}>
            <thead>
              <tr>
                {['Item', 'In stock', 'State', 'Low at', 'Cost', 'Value'].map((head) => (
                  <th key={head} className="whitespace-nowrap text-label font-semibold">
                    {head}
                  </th>
                ))}
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => {
                const level = levelAt(item, outletId);
                const held = (level?.qty ?? 0) > 0;
                return (
                  <tr key={item.id}>
                    <td className="min-w-40 text-ink">
                      <span className="block font-semibold">{item.name}</span>
                      {item.category && <span className="text-micro text-ink-muted">{item.category}</span>}
                    </td>
                    <td className="tnum whitespace-nowrap font-semibold text-ink">{level ? qtyText(level.qty, item.unit) : '–'}</td>
                    <td>{item.active ? <StateBadge state={stateOf(item, outletId)} /> : <Badge tone="neutral" size="sm">Archived</Badge>}</td>
                    <td className="tnum whitespace-nowrap text-ink-secondary">{level?.reorderLevel ? qtyText(level.reorderLevel, item.unit) : '–'}</td>
                    <td className="tnum whitespace-nowrap text-ink-secondary">{formatCurrency(Number(item.cost))}</td>
                    <td className="tnum whitespace-nowrap text-ink">{level ? formatCurrency(Math.max(0, level.qty) * Number(item.cost)) : '–'}</td>
                    <td>
                      <span className="flex justify-end gap-1.5">
                        {item.active && (
                          <IconButton title={held ? 'Record wastage' : 'Nothing here to waste'} aria-label={`Record wastage of ${item.name}`} disabled={!held} className="disabled:opacity-40" onClick={() => setMoving({ item, how: 'waste' })}>
                            <Lucide.Trash size={14} />
                          </IconButton>
                        )}
                        {item.active && outlets.length > 1 && (
                          <IconButton title={held ? 'Move to another outlet' : 'Nothing here to move'} aria-label={`Move ${item.name} to another outlet`} disabled={!held} className="disabled:opacity-40" onClick={() => setMoving({ item, how: 'transfer' })}>
                            <Lucide.ArrowLeftRight size={14} />
                          </IconButton>
                        )}
                        <IconButton title={`Edit ${item.name}`} aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>
                          <Lucide.Pencil size={14} />
                        </IconButton>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableContainer>
      )}
      {editing !== undefined && <StockItemDialog propertyId={propertyId} outletId={outletId} item={editing} onClose={() => setEditing(undefined)} onSaved={reload} />}
      {moving && <MoveDialog propertyId={propertyId} outletId={outletId} {...moving} onClose={() => setMoving(null)} onSaved={reload} />}
    </>
  );
}
