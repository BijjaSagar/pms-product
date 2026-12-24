import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field, Switch } from '../shared/components/ui/controls';
import { Card, CardTitle } from '../shared/components/ui/display';
import { Modal } from '../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextField } from '../shared/components/ui/primitives';
import { formatCurrency } from '../shared/utils/currency';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { TAX_CATEGORIES, taxOf, type MenuItem, type TaxId } from './posData';
import { PosPage } from './PosPage';

function ItemDialog({ item, onClose }: { item: MenuItem | null; onClose: () => void }) {
  const { categories, stations, saveItem } = usePos();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? categories[0]?.name ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [tax, setTax] = useState<TaxId>(item?.tax ?? 'gst5');
  const [stationId, setStationId] = useState(item?.stationId ?? stations[0]?.id ?? '');
  const valid = name.trim() && category && Number(price) > 0 && stationId;

  const save = async () => {
    setSaving(true);
    const done = await saveItem({ id: item?.id, name: name.trim(), category, price: Number(price), tax, stationId });
    setSaving(false);
    if (!done) return;
    toast(item ? 'Item updated' : 'Item added', { detail: name.trim(), tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? `Edit ${item.name}` : 'Add an item'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saving || !valid} onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      {categories.length === 0 && <p className="text-label text-ink-secondary">Add a category in POS Settings first.</p>}
      {stations.length === 0 && <p className="text-label text-ink-secondary">Add a kitchen station in POS Settings first.</p>}
      <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
        <Field label="Item name" required>
          <TextField autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Category" required>
          <SelectField value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((entry) => (
              <option key={entry.id} value={entry.name}>
                {entry.name}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label="Price before tax" required>
          <TextField type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Tax category">
          <SelectField value={tax} onChange={(e) => setTax(e.target.value as TaxId)}>
            {TAX_CATEGORIES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label="Station">
          <SelectField value={stationId} onChange={(e) => setStationId(e.target.value)}>
            {stations.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </SelectField>
        </Field>
      </div>
    </Modal>
  );
}

export function PosMenu() {
  const { menu, categories, stations, loaded, setAvailable } = usePos();
  // undefined: closed; null: a new item.
  const [editing, setEditing] = useState<MenuItem | null | undefined>(undefined);

  return (
    <PosPage
      icon={Lucide.UtensilsCrossed}
      title="Menu"
      subtitle="Items, prices before tax, tax category and station"
      action={
        <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setEditing(null)}>
          Add item
        </Button>
      }
    >
      {menu.length === 0 && <p className="py-8 text-center text-label text-ink-secondary">{loaded ? 'No items yet.' : 'Loading the menu…'}</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {categories.map(({ name }) => name).filter((name) => menu.some((item) => item.category === name)).map((category) => (
          <Card key={category}>
            <CardTitle title={category} icon={Lucide.UtensilsCrossed} />
            <ul className="mt-3 divide-y divide-divider">
              {menu
                .filter((item) => item.category === category)
                .map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-label">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{item.name}</span>
                      <span className="text-ink-secondary">
                        {taxOf(item.tax).label} · {stations.find((station) => station.id === item.stationId)?.name ?? 'No station'}
                      </span>
                    </span>
                    <span className="tnum text-ink">{formatCurrency(item.price)}</span>
                    <IconButton title={`Edit ${item.name}`} aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>
                      <Lucide.Pencil size={16} />
                    </IconButton>
                    <Switch
                      label={`${item.name} is available`}
                      checked={item.available}
                      onChange={(available) => void setAvailable(item.id, available)}
                    />
                  </li>
                ))}
            </ul>
          </Card>
        ))}
      </div>
      {editing !== undefined && <ItemDialog item={editing} onClose={() => setEditing(undefined)} />}
    </PosPage>
  );
}
