import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Badge } from '../../shared/components/ui/display';
import { OpsError } from '../../shared/components/ui/ops';
import { Modal } from '../../shared/components/ui/overlays';
import { Button, IconButton, TextField } from '../../shared/components/ui/primitives';
import { posStockApi, type Supplier } from '../../shared/services/posStockApi';
import { toast } from '../../shared/utils/toast';
import { Empty } from '../PosPage';
import { attempt, useServer } from '../useServer';

const FORM = 'pos-supplier-form';

function SupplierDialog({ propertyId, supplier, onClose, onSaved }: { propertyId: string; supplier: Supplier | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(supplier?.name ?? '');
  const [phone, setPhone] = useState(supplier?.phone ?? '');
  const [gstin, setGstin] = useState(supplier?.gstin ?? '');
  const [note, setNote] = useState(supplier?.note ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (active: boolean) => {
    if (!name.trim() || saving) return;
    setSaving(true);
    const body = { name: name.trim(), phone: phone.trim(), gstin: gstin.trim(), note: note.trim() };
    const done = await attempt(() => (supplier ? posStockApi.updateSupplier(propertyId, supplier.id, { ...body, active }) : posStockApi.addSupplier(propertyId, body)));
    setSaving(false);
    if (!done) return;
    onSaved();
    toast(!supplier ? 'Supplier added' : active === supplier.active ? 'Supplier updated' : active ? 'Supplier brought back' : 'Supplier archived', { detail: name.trim(), tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={supplier ? `Edit ${supplier.name}` : 'Add a supplier'}
      footer={
        <>
          {supplier && (
            <Button className="mr-auto" disabled={saving || !name.trim()} onClick={() => void save(!supplier.active)}>
              {supplier.active ? 'Archive' : 'Bring back'}
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !name.trim()}>
            {supplier ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="grid grid-cols-1 gap-3.5 py-2 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save(supplier?.active ?? true);
        }}
      >
        <Field label="Supplier name" required>
          <TextField autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Phone">
          <TextField type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="GSTIN" hint="15 letters and digits">
          <TextField value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value)} />
        </Field>
        <Field label="Note">
          <TextField value={note} maxLength={200} placeholder="Delivers Monday and Thursday" onChange={(e) => setNote(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export function PosSuppliersTab({ propertyId }: { propertyId: string }) {
  const { data: suppliers, problem, reload } = useServer(`suppliers:${propertyId}`, () => posStockApi.suppliers(propertyId));
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined);

  return (
    <>
      <div className="flex justify-end">
        <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setEditing(null)}>
          Add supplier
        </Button>
      </div>
      {problem && <OpsError message={problem} onRetry={reload} />}
      {!suppliers && !problem && <p className="py-8 text-center text-label text-ink-muted">Loading the suppliers…</p>}
      {suppliers?.length === 0 && <Empty icon={Lucide.Contact} title="No suppliers yet" hint="Add who you buy from. A purchase is made to a supplier." />}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {suppliers
          ?.toSorted((a, b) => Number(b.active) - Number(a.active))
          .map((supplier) => (
            <li key={supplier.id} className="pms-card flex min-w-0 items-start gap-3 p-4">
              <span className="min-w-0 flex-1 text-label text-ink-secondary">
                <span className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="break-words text-title font-bold text-ink">{supplier.name}</span>
                  {!supplier.active && <Badge tone="neutral" size="sm">Archived</Badge>}
                </span>
                {supplier.phone && <span className="tnum block">{supplier.phone}</span>}
                {supplier.gstin && <span className="block">GSTIN {supplier.gstin}</span>}
                {supplier.note && <span className="block break-words">{supplier.note}</span>}
              </span>
              <IconButton title={`Edit ${supplier.name}`} aria-label={`Edit ${supplier.name}`} onClick={() => setEditing(supplier)}>
                <Lucide.Pencil size={14} />
              </IconButton>
            </li>
          ))}
      </ul>
      {editing !== undefined && <SupplierDialog propertyId={propertyId} supplier={editing} onClose={() => setEditing(undefined)} onSaved={reload} />}
    </>
  );
}
