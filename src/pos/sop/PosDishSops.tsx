import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../shared/components/ui/display';
import { FilterChips, OpsError } from '../../shared/components/ui/ops';
import { ConfirmDialog, Modal } from '../../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextArea, TextField } from '../../shared/components/ui/primitives';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { posSopApi, type DishSop } from '../../shared/services/posSopApi';
import { posStockApi, type StockItem, type StockUnit } from '../../shared/services/posStockApi';
import { formatCurrency } from '../../shared/utils/currency';
import { toast } from '../../shared/utils/toast';
import { usePos } from '../posContext';
import { newId, type MenuItem } from '../posData';
import { Empty } from '../PosPage';
import { shortUnit, typedNumber, unitsFor } from '../stockUnits';
import { attempt, useServer } from '../useServer';
import { SopDialog } from './SopView';

const FORM = 'pos-sop-form';

function EditDialog({ propertyId, dish, sop, stock, onClose, onSaved }: { propertyId: string; dish: MenuItem; sop?: DishSop; stock: StockItem[]; onClose: () => void; onSaved: () => void }) {
  const [minutes, setMinutes] = useState(sop?.prepMinutes ? String(sop.prepMinutes) : '');
  const [steps, setSteps] = useState(sop?.steps.join('\n') ?? '');
  const [notes, setNotes] = useState(sop?.notes ?? '');
  const [lines, setLines] = useState(() => (sop?.ingredients ?? []).map((line) => ({ id: newId(), itemId: line.stockItemId, qty: String(line.qty), unit: line.unit })));
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const change = (id: string, next: Partial<(typeof lines)[number]>) => setLines(lines.map((line) => (line.id === id ? { ...line, ...next } : line)));
  const ingredients = lines.flatMap((line) => {
    const qty = typedNumber(line.qty);
    return line.itemId && qty ? [{ stockItemId: line.itemId, qty, unit: line.unit }] : [];
  });
  const typedSteps = steps.split('\n').map((step) => step.trim()).filter(Boolean);
  const time = minutes.trim() === '' ? undefined : Number(minutes);
  const timeOk = time === undefined || (Number.isInteger(time) && time >= 1 && time <= 1440);
  const valid = timeOk && ingredients.length === lines.length && (ingredients.length > 0 || typedSteps.length > 0);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const done = await attempt(() => posSopApi.saveDish(propertyId, dish.id, { prepMinutes: time, steps: typedSteps, notes: notes.trim(), ingredients }));
    setSaving(false);
    if (!done) return;
    onSaved();
    toast('SOP saved', { detail: dish.name, tone: 'success' });
    onClose();
  };

  return (
    <>
      <Modal
        open
        wide
        onClose={onClose}
        title={`SOP of ${dish.name}`}
        subtitle="For one portion"
        footer={
          <>
            {sop && (
              <Button className="mr-auto" onClick={() => setRemoving(true)}>
                Remove SOP
              </Button>
            )}
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
              Save
            </Button>
          </>
        }
      >
        <form
          id={FORM}
          className="flex flex-col gap-4 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="pms-label mb-1.5">Ingredients</legend>
            {lines.map((line) => {
              const item = stock.find((entry) => entry.id === line.itemId);
              return (
                <div key={line.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 sm:grid-cols-[3fr_1fr_auto_auto]">
                  <SelectField
                    className="col-span-3 sm:col-span-1"
                    aria-label="Ingredient"
                    value={line.itemId}
                    onChange={(e) => {
                      const next = stock.find((entry) => entry.id === e.target.value);
                      change(line.id, { itemId: e.target.value, unit: next ? unitsFor(next.unit)[0] : line.unit });
                    }}
                  >
                    <option value="">Choose an ingredient</option>
                    {stock
                      .filter((entry) => entry.id === line.itemId || !lines.some((other) => other.itemId === entry.id))
                      .map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name}
                        </option>
                      ))}
                  </SelectField>
                  <TextField type="number" min={0} step="any" placeholder="Quantity" aria-label={`Quantity of ${item?.name ?? 'the ingredient'}`} value={line.qty} onChange={(e) => change(line.id, { qty: e.target.value })} />
                  <SelectField className="w-20" aria-label={`Unit of ${item?.name ?? 'the ingredient'}`} value={line.unit} onChange={(e) => change(line.id, { unit: e.target.value as StockUnit })}>
                    {unitsFor(item?.unit ?? line.unit).map((unit) => (
                      <option key={unit} value={unit}>
                        {shortUnit(unit)}
                      </option>
                    ))}
                  </SelectField>
                  <IconButton title="Take this ingredient off" aria-label={`Take ${item?.name ?? 'this ingredient'} off`} onClick={() => setLines(lines.filter((entry) => entry.id !== line.id))}>
                    <Lucide.X size={14} />
                  </IconButton>
                </div>
              );
            })}
            {stock.length === 0 ? (
              <p className="text-label text-ink-muted">Ingredients are picked from the stock items. Add those under Inventory first; the steps can be written now.</p>
            ) : (
              <Button className="self-start" icon={<Lucide.Plus size={14} />} disabled={lines.length >= stock.length} onClick={() => setLines([...lines, { id: newId(), itemId: '', qty: '', unit: 'G' }])}>
                Add ingredient
              </Button>
            )}
          </fieldset>
          <Field label="Steps" hint="One step on each line">
            <TextArea rows={7} value={steps} placeholder={'Marinate the paneer for 10 minutes\nGrill until golden'} onChange={(e) => setSteps(e.target.value)} />
          </Field>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_3fr]">
            <Field label="Time in minutes" error={timeOk ? undefined : 'Whole minutes, up to 1440'}>
              <TextField type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </Field>
            <Field label="Notes" hint="Plating, allergens, what to watch">
              <TextArea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        danger
        title={`Remove the SOP of ${dish.name}?`}
        body="Its steps and ingredients are removed. Selling the dish then no longer takes anything off the stock."
        confirmLabel="Remove SOP"
        onConfirm={async () => {
          if (!(await attempt(() => posSopApi.removeDish(propertyId, dish.id)))) return;
          onSaved();
          onClose();
        }}
      />
    </>
  );
}

export function PosDishSopsTab({ propertyId }: { propertyId: string }) {
  const { can } = useAuth();
  const { menu, categories, loaded } = usePos();
  const mayWrite = can('pos.sop');
  const sops = useServer(`sops:${propertyId}`, () => posSopApi.dishes(propertyId));
  const stock = useServer(`ingredients:${propertyId}:${mayWrite}`, async () => (mayWrite ? (await posStockApi.items(propertyId)).filter((item) => item.active) : []));
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<'all' | 'with' | 'without'>('all');
  const [open, setOpen] = useState<{ dish: MenuItem; edit: boolean } | null>(null);
  const byDish = new Map(sops.data?.map((sop) => [sop.itemId, sop]));
  const written = menu.filter((dish) => byDish.has(dish.id)).length;
  const shown = menu.filter((dish) => dish.name.toLowerCase().includes(search.trim().toLowerCase()) && (show === 'all' || byDish.has(dish.id) === (show === 'with')));
  const problem = sops.problem ?? stock.problem;
  const openSop = open ? byDish.get(open.dish.id) : undefined;

  if (!sops.data) {
    return problem ? <OpsError message={problem} onRetry={sops.reload} /> : <p className="py-8 text-center text-label text-ink-muted">Loading the SOPs…</p>;
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          label="Show"
          value={show}
          onChange={setShow}
          options={[{ id: 'all', label: 'All dishes', count: menu.length }, { id: 'with', label: 'With an SOP', count: written }, { id: 'without', label: 'Without', count: menu.length - written }]}
        />
        <TextField className="w-full sm:w-56" aria-label="Search dish" placeholder="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {problem && <OpsError message={problem} onRetry={() => { sops.reload(); stock.reload(); }} />}
      {loaded && shown.length === 0 && <Empty icon={Lucide.BookOpenText} title="No dish to show" hint={menu.length ? 'No dish fits what you chose.' : 'The menu has no items yet.'} />}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {categories.filter(({ name }) => shown.some((dish) => dish.category === name)).map((category) => (
          <Card key={category.id}>
            <CardTitle title={category.name} icon={Lucide.UtensilsCrossed} />
            <ul className="divide-y divide-divider">
              {shown.filter((dish) => dish.category === category.name).map((dish) => {
                const sop = byDish.get(dish.id);
                const cost = Number(sop?.cost ?? 0);
                return (
                  <li key={dish.id} className="flex items-center gap-3 py-2.5 text-label">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{dish.name}</span>
                      <span className="text-ink-secondary">
                        {sop
                          ? [
                              `${sop.ingredients.length} ${sop.ingredients.length === 1 ? 'ingredient' : 'ingredients'}`,
                              `${sop.steps.length} ${sop.steps.length === 1 ? 'step' : 'steps'}`,
                              cost > 0 && `costs ${formatCurrency(cost)}, ${Math.round((cost / dish.price) * 100)}% of the price`,
                            ].filter(Boolean).join(' · ')
                          : 'No SOP yet'}
                      </span>
                    </span>
                    {sop && !sop.ingredients.length && <Badge tone="warning" size="sm">No stock used</Badge>}
                    {sop && (
                      <Button aria-label={`Open the SOP of ${dish.name}`} onClick={() => setOpen({ dish, edit: false })}>
                        Open
                      </Button>
                    )}
                    {mayWrite && (
                      <IconButton
                        title={sop ? `Edit the SOP of ${dish.name}` : `Write the SOP of ${dish.name}`}
                        aria-label={sop ? `Edit the SOP of ${dish.name}` : `Write the SOP of ${dish.name}`}
                        disabled={!stock.data}
                        className="disabled:opacity-40"
                        onClick={() => setOpen({ dish, edit: true })}
                      >
                        {sop ? <Lucide.Pencil size={14} /> : <Lucide.Plus size={14} />}
                      </IconButton>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
      {open?.edit && stock.data && <EditDialog propertyId={propertyId} dish={open.dish} sop={openSop} stock={stock.data} onClose={() => setOpen(null)} onSaved={sops.reload} />}
      {open && !open.edit && openSop && <SopDialog name={open.dish.name} sop={openSop} onClose={() => setOpen(null)} onEdit={mayWrite && stock.data ? () => setOpen({ ...open, edit: true }) : undefined} />}
    </>
  );
}
