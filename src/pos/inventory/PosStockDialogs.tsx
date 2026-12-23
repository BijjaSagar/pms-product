import { useState } from 'react';
import { Field } from '../../shared/components/ui/controls';
import { Modal } from '../../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../../shared/components/ui/primitives';
import { posStockApi, type StockItem, type StockUnit } from '../../shared/services/posStockApi';
import { toast } from '../../shared/utils/toast';
import { usePos } from '../posContext';
import { newId } from '../posData';
import { UNITS, qtyText, shortUnit, typedNumber } from '../stockUnits';
import { attempt } from '../useServer';
import { levelAt } from './stockState';

const FORM = 'pos-stock-form';

/** Adds a stock item, or changes one: its details, and when it counts as low at the outlet on show. */
export function StockItemDialog({ propertyId, outletId, item, onClose, onSaved }: { propertyId: string; outletId: string; item: StockItem | null; onClose: () => void; onSaved: () => void }) {
  const { outlets } = usePos();
  const level = item ? levelAt(item, outletId) : undefined;
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [unit, setUnit] = useState<StockUnit>(item?.unit ?? 'KG');
  const [cost, setCost] = useState(item ? String(Number(item.cost)) : '');
  const [reorder, setReorder] = useState(String(level?.reorderLevel ?? 0));
  const [saving, setSaving] = useState(false);
  const price = cost.trim() === '' ? 0 : typedNumber(cost);
  const low = reorder.trim() === '' ? 0 : typedNumber(reorder);
  const valid = name.trim() !== '' && price !== null && low !== null;

  const save = async (active: boolean) => {
    if (!valid || saving) return;
    setSaving(true);
    const body = { name: name.trim(), category: category.trim(), unit, cost: price };
    const done = await attempt(async () => {
      if (!item) return posStockApi.addItem(propertyId, body);
      await posStockApi.updateItem(propertyId, item.id, { ...body, active });
      if (level && active && low !== level.reorderLevel) await posStockApi.setReorder(propertyId, item.id, outletId, low);
    });
    setSaving(false);
    onSaved();
    if (!done) return;
    toast(!item ? 'Stock item added' : active === item.active ? 'Stock item updated' : active ? 'Stock item brought back' : 'Stock item archived', { detail: name.trim(), tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? `Edit ${item.name}` : 'Add a stock item'}
      footer={
        <>
          {item && (
            <Button className="mr-auto" disabled={saving || !valid} onClick={() => void save(!item.active)}>
              {item.active ? 'Archive' : 'Bring back'}
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            {item ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="grid grid-cols-1 gap-3.5 py-2 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save(item?.active ?? true);
        }}
      >
        <Field label="Item name" required>
          <TextField autoFocus value={name} maxLength={60} placeholder="Paneer" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Group" hint="For finding it again, such as Dairy">
          <TextField value={category} maxLength={40} placeholder="Dairy" onChange={(e) => setCategory(e.target.value)} />
        </Field>
        <Field label="Kept in" required hint={item ? 'Cannot change once the item is in use' : 'Dishes may use grams of a kilogram'}>
          <SelectField value={unit} onChange={(e) => setUnit(e.target.value as StockUnit)}>
            {UNITS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label={`Cost of one ${shortUnit(unit)}`} hint="A delivery replaces it with the price paid">
          <TextField type="number" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        {level && (
          <Field label={`Low at ${outlets.find((outlet) => outlet.id === outletId)?.name ?? 'this outlet'} (${shortUnit(unit)})`} hint="0 for no warning" className="sm:col-span-2">
            <TextField type="number" min={0} step="any" value={reorder} onChange={(e) => setReorder(e.target.value)} />
          </Field>
        )}
      </form>
    </Modal>
  );
}

/** Takes stock off an outlet: thrown away, or moved to another one. */
export function MoveDialog({ propertyId, outletId, item, how, onClose, onSaved }: { propertyId: string; outletId: string; item: StockItem; how: 'waste' | 'transfer'; onClose: () => void; onSaved: () => void }) {
  const { outlets } = usePos();
  const others = outlets.filter((outlet) => outlet.id !== outletId);
  const [key] = useState(newId);
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const held = levelAt(item, outletId)?.qty ?? 0;
  const amount = typedNumber(qty);
  const over = amount !== null && amount > held;
  const valid = amount !== null && amount > 0 && !over && (how === 'waste' ? reason.trim() !== '' : to !== '');

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const done = await attempt(() =>
      how === 'waste'
        ? posStockApi.waste(propertyId, key, { outletId, stockItemId: item.id, qty: amount, reason: reason.trim() })
        : posStockApi.transfer(propertyId, key, { fromOutletId: outletId, toOutletId: to, stockItemId: item.id, qty: amount }),
    );
    setSaving(false);
    onSaved();
    if (!done) return;
    toast(how === 'waste' ? 'Wastage recorded' : 'Stock moved', { detail: `${qtyText(amount, item.unit)} ${item.name}`, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={how === 'waste' ? `Wastage of ${item.name}` : `Move ${item.name}`}
      subtitle={`${outlets.find((outlet) => outlet.id === outletId)?.name} has ${qtyText(held, item.unit)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            {how === 'waste' ? 'Record' : 'Move'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="grid grid-cols-1 gap-3.5 py-2 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label={`Quantity (${shortUnit(item.unit)})`} required error={over ? 'More than there is' : undefined}>
          <TextField autoFocus type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        {how === 'waste' ? (
          <Field label="Reason" required>
            <TextField value={reason} maxLength={100} placeholder="Expired" onChange={(e) => setReason(e.target.value)} />
          </Field>
        ) : (
          <Field label="To" required>
            <SelectField value={to} onChange={(e) => setTo(e.target.value)}>
              {others.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </SelectField>
          </Field>
        )}
      </form>
    </Modal>
  );
}
