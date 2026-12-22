import { useRef, useState } from 'react';
import { Field } from '../shared/components/ui/controls';
import { ConfirmDialog, Modal } from '../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../shared/components/ui/primitives';
import type { PosSetupList } from '../shared/services/posApi';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import type { Named, PosTable } from './posData';
import { nextName } from './tableState';

const FORM = 'pos-setup-form';

/** Adds an outlet, a station, a printer (with its station) or a category, or renames an outlet or a category. */
export function NameDialog({
  list,
  what,
  title,
  label,
  placeholder,
  station,
  entry,
  onClose,
}: {
  list: Exclude<PosSetupList, 'tables'>;
  /** What the notice calls it, e.g. "Outlet". */
  what: string;
  title: string;
  label: string;
  placeholder: string;
  station?: Named;
  /** What to rename; absent when adding. */
  entry?: Named;
  onClose: () => void;
}) {
  const { addSetup, renameSetup } = usePos();
  const [name, setName] = useState(entry?.name ?? '');
  const [saving, setSaving] = useState(false);
  const typed = name.trim();

  const save = async () => {
    if (!typed || saving) return;
    setSaving(true);
    const done = await (entry && (list === 'outlets' || list === 'categories') ? renameSetup(list, entry.id, typed) : addSetup(list, { name: typed, ...(station ? { stationId: station.id } : {}) }));
    setSaving(false);
    if (!done) return;
    toast(`${what} ${entry ? 'renamed' : 'added'}`, { detail: typed, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !typed}>
            {entry ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="py-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={label} required>
          <TextField autoFocus value={name} maxLength={40} placeholder={placeholder} onChange={(e) => setName(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

/** Edits a table, or adds tables one after another: it can stay open with the next name filled in. */
export function TableDialog({ outletId: first, table, onClose }: { outletId: string; table?: PosTable; onClose: () => void }) {
  const { outlets, tables, addSetup, updateTable } = usePos();
  const suggest = (id: string) => nextName(tables.filter((entry) => entry.outletId === id).at(-1)?.name ?? 'T0');
  const [outletId, setOutletId] = useState(first);
  const [name, setName] = useState(() => table?.name ?? suggest(first));
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // The kitchen and the bill already carry the name while an order is open.
  const occupied = Boolean(tables.find((entry) => entry.id === table?.id)?.lines.length);
  const typed = name.trim();
  const count = Number(seats);
  const seatsOk = Number.isInteger(count) && count >= 1 && count <= 30;
  const valid = Boolean(typed) && seatsOk && outlets.some((outlet) => outlet.id === outletId);

  const save = async (another: boolean) => {
    if (!valid || saving) return;
    setSaving(true);
    const done = await (table ? updateTable(table.id, { name: typed, seats: count }) : addSetup('tables', { name: typed, outletId, seats: count }));
    setSaving(false);
    if (!done) return;
    toast(table ? 'Table updated' : 'Table added', { detail: typed, tone: 'success' });
    if (!another) return onClose();
    setName(nextName(typed));
    nameRef.current?.focus();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={table ? `Edit table ${table.name}` : 'Add a table'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {!table && (
            <Button disabled={saving || !valid} onClick={() => void save(true)}>
              Add and next
            </Button>
          )}
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            {table ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="grid grid-cols-1 gap-3.5 py-2 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(false);
        }}
      >
        {!table && (
          <Field label="Outlet" required className="sm:col-span-2">
            <SelectField
              value={outletId}
              onChange={(e) => {
                setOutletId(e.target.value);
                setName(suggest(e.target.value));
              }}
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </SelectField>
          </Field>
        )}
        <Field label="Table name" required hint={occupied ? 'It can be renamed once its order is closed' : undefined}>
          <TextField ref={nameRef} autoFocus={!occupied} disabled={occupied} value={name} maxLength={40} placeholder="T1" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Seats" required error={seatsOk ? undefined : 'From 1 to 30'}>
          <TextField type="number" min={1} max={30} step={1} value={seats} onChange={(e) => setSeats(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

/** Asks before anything is taken out of the set-up. */
export function RemoveDialog({ list, entry, what, onClose }: { list: PosSetupList; entry: Named; what: string; onClose: () => void }) {
  const { removeSetup } = usePos();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    const done = await removeSetup(list, entry.id);
    setBusy(false);
    if (done) toast('Removed', { detail: entry.name, tone: 'success' });
    onClose();
  };
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={remove}
      autoClose={false}
      busy={busy}
      danger
      title={`Remove ${what} ${entry.name}?`}
      body="It will no longer appear anywhere in the point of sale. Past bills stay as they are."
      confirmLabel="Remove"
    />
  );
}
