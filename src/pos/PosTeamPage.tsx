import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../shared/components/feedback/Skeleton';
import { Field } from '../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { ConfirmDialog, Modal } from '../shared/components/ui/overlays';
import { Button, Checkbox, IconButton, TextArea, TextField } from '../shared/components/ui/primitives';
import { StaffPanel } from '../shared/features/staff/StaffPanel';
import { displayError } from '../shared/services/errors';
import { posApi, type PosPermission, type PosRole } from '../shared/services/posApi';
import { requireActivePropertyId } from '../shared/services/propertyAccess';
import { useApiResource } from '../shared/services/useApiResource';
import { toast } from '../shared/utils/toast';
import { EmptyNote } from '../shared/components/ui/ops';

const ACCESS: { permission: PosPermission; label: string; needs?: PosPermission }[] = [
  { permission: 'pos.read', label: 'Open the point of sale' },
  { permission: 'pos.manage', label: 'Open tables and take orders', needs: 'pos.read' },
  { permission: 'pos.settle', label: 'Make bills, take payment and charge rooms', needs: 'pos.read' },
  { permission: 'pos.shift', label: 'Open and close a shift', needs: 'pos.read' },
  { permission: 'pos.discount', label: 'Give discounts above the limit', needs: 'pos.read' },
  { permission: 'pos.void', label: 'Void items already sent', needs: 'pos.read' },
  { permission: 'pos.approve', label: 'Approve voids, discounts and refunds; close the day', needs: 'pos.read' },
  { permission: 'pos.menu', label: 'Change the menu, its categories and prices', needs: 'pos.read' },
  { permission: 'pos.setup', label: 'Set up outlets, stations, printers and tables', needs: 'pos.read' },
  { permission: 'kitchen.read', label: 'Open the kitchen' },
  { permission: 'kitchen.manage', label: 'Manage kitchen orders', needs: 'kitchen.read' },
];

function RoleDialog({ propertyId, role, onClose, onSaved }: { propertyId: string; role: PosRole | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(role?.name.replace(/^POS /, '') ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [held, setHeld] = useState<Set<string>>(() => new Set(role?.permissions ?? ['pos.read']));
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = ACCESS.filter((item) => held.has(item.permission)).map((item) => item.permission);
  const errors = {
    name: name.trim().length < 2 ? 'Enter the role name.' : undefined,
    access: chosen.length === 0 ? 'Give the role at least one permission.' : undefined,
  };

  // Doing something in an area needs the area open, so the two are ticked and cleared together.
  const toggle = (permission: PosPermission, on: boolean) => {
    const next = new Set(held);
    if (on) {
      next.add(permission);
      const needs = ACCESS.find((item) => item.permission === permission)?.needs;
      if (needs) next.add(needs);
    } else {
      next.delete(permission);
      for (const item of ACCESS) if (item.needs === permission) next.delete(item.permission);
    }
    setHeld(next);
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.access) return;
    setSaving(true);
    setError(null);
    try {
      const body = { name: name.trim(), description: description.trim(), permissions: chosen };
      const saved = role ? await posApi.roles.update(propertyId, role.id, body) : await posApi.roles.create(propertyId, body);
      toast(role ? 'Role updated' : 'Role created', { detail: saved.name, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={role ? `Edit ${role.name}` : 'Create a POS role'}
      subtitle="The name always starts with POS"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Saving…' : role ? 'Save changes' : 'Create role'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 py-2">
        <Field label="Role name" required error={attempted ? errors.name : undefined} hint={name.trim() ? `Saved as POS ${name.trim().replace(/^pos(?![a-z])[\s_-]*/i, '')}` : 'For example Waiter, Cashier or Chef'}>
          <TextField autoFocus value={name} maxLength={50} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Description">
          <TextArea value={description} maxLength={200} rows={2} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <legend className="mb-1 text-body font-semibold text-ink">What this role can do</legend>
          {ACCESS.map((item) => (
            <Checkbox key={item.permission} label={item.label} checked={held.has(item.permission)} onChange={(e) => toggle(item.permission, e.target.checked)} />
          ))}
        </fieldset>
        {attempted && errors.access ? (
          <p role="alert" className="text-label text-danger-text">
            {errors.access}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

type Dialog = { kind: 'none' } | { kind: 'edit'; role: PosRole | null } | { kind: 'delete'; role: PosRole };

/** Where the POS Admin creates the POS roles and places people in them. */
export function PosTeamPage() {
  const propertyId = requireActivePropertyId();
  const roles = useApiResource(() => posApi.roles.list(propertyId), [propertyId]);
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const [deleting, setDeleting] = useState(false);
  // The team panel reads the role list once, so it is rebuilt after a role changes.
  const [version, setVersion] = useState(0);

  const close = () => setDialog({ kind: 'none' });
  const changed = () => {
    close();
    roles.refresh();
    setVersion((value) => value + 1);
  };

  const remove = async (role: PosRole) => {
    setDeleting(true);
    try {
      await posApi.roles.remove(propertyId, role.id);
      toast('Role deleted', { detail: role.name, tone: 'success' });
      changed();
    } catch (cause) {
      toast('Could not delete the role', { detail: displayError(cause), tone: 'danger' });
      close();
    } finally {
      setDeleting(false);
    }
  };

  const list = roles.data;
  return (
    <div className="pms-page">
      <Card>
        <CardTitle
          title="POS roles"
          subtitle="Roles of the point of sale and the kitchen"
          action={
            <Button variant="secondary" onClick={() => setDialog({ kind: 'edit', role: null })} icon={<Lucide.Plus size={16} />}>
              Create role
            </Button>
          }
        />
        {!list && roles.loading ? (
          <CardSkeleton lines={3} label="Loading POS roles" />
        ) : roles.error && !list ? (
          <p role="alert" className="py-2 text-center text-label text-danger-text">
            Could not load the POS roles: {roles.error}
          </p>
        ) : list?.length === 0 ? (
          <EmptyNote>No POS roles yet. Create one, then add people to it</EmptyNote>
        ) : (
          <ul className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {list?.map((role) => (
              <li key={role.id} className="pms-panel flex min-w-0 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-body font-semibold text-ink">{role.name}</h3>
                    {role.description ? <p className="mt-0.5 text-label text-ink-secondary">{role.description}</p> : null}
                  </div>
                  <span className="flex flex-none gap-1">
                    <IconButton title={`Edit ${role.name}`} aria-label={`Edit ${role.name}`} onClick={() => setDialog({ kind: 'edit', role })}>
                      <Lucide.Pencil size={16} />
                    </IconButton>
                    <IconButton title={`Delete ${role.name}`} aria-label={`Delete ${role.name}`} onClick={() => setDialog({ kind: 'delete', role })}>
                      <Lucide.Trash2 size={16} />
                    </IconButton>
                  </span>
                </div>
                <p className="tnum text-label text-ink-secondary">{role.staffCount === 1 ? '1 person' : `${role.staffCount} people`}</p>
                <ul className="flex flex-wrap gap-2" aria-label={`What ${role.name} can do`}>
                  {ACCESS.filter((item) => role.permissions.includes(item.permission)).map((item) => (
                    <li key={item.permission}>
                      <Badge tone="neutral">
                        {item.label}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <StaffPanel key={version} propertyId={propertyId} title="POS team" subtitle="People who work in a POS role" api={posApi.staff} onChanged={roles.refresh} />

      {dialog.kind === 'edit' ? <RoleDialog propertyId={propertyId} role={dialog.role} onClose={close} onSaved={changed} /> : null}
      {dialog.kind === 'delete' ? (
        <ConfirmDialog
          open
          danger
          autoClose={false}
          busy={deleting}
          onClose={close}
          onConfirm={() => remove(dialog.role)}
          title={`Delete ${dialog.role.name}?`}
          body={dialog.role.staffCount > 0 ? `${dialog.role.name} still has people. Move them to another POS role first.` : `${dialog.role.name} can no longer be chosen.`}
          confirmLabel="Delete role"
        />
      ) : null}
    </div>
  );
}
