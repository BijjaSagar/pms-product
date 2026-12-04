import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ConfirmDialog, Modal } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, IconButton, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { toast } from '../../../shared/utils/toast';
import { displayError } from '../../../shared/services/errors';
import { departmentApi } from '../../../shared/services/departmentApi';
import type { Department, PermissionArea } from '../../../shared/services/departmentApi';
import { useApiResource } from '../../../shared/services/useApiResource';

/** The areas a department can open, in the order the editor lists them. */
const openAreas = (areas: PermissionArea[], held: ReadonlySet<string>) => areas.filter((area) => held.has(area.open));

const actionCount = (areas: PermissionArea[], held: ReadonlySet<string>) =>
  areas.reduce((sum, area) => sum + area.actions.filter((action) => held.has(action.permission)).length, 0);

function AreaRow({ area, held, locked, onChange }: { area: PermissionArea; held: ReadonlySet<string>; locked: boolean; onChange: (next: Set<string>) => void }) {
  const isOpen = held.has(area.open);
  const toggleOpen = (next: boolean) => {
    const copy = new Set(held);
    // Closing an area takes its actions with it: none of them works without it.
    for (const permission of [area.open, ...area.actions.map((action) => action.permission)]) {
      if (next && permission === area.open) copy.add(permission);
      if (!next) copy.delete(permission);
    }
    onChange(copy);
  };
  const toggleAction = (permission: string, next: boolean) => {
    const copy = new Set(held);
    if (next) {
      copy.add(permission);
      copy.add(area.open);
    } else copy.delete(permission);
    onChange(copy);
  };

  return (
    <li className={`rounded-xl border p-3 ${isOpen ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-body font-semibold text-ink">{area.label}</span>
        <span className="flex items-center gap-2 text-label text-ink-secondary">
          {isOpen ? 'Can open' : 'Hidden'}
          <Switch label={`${area.label}: can open`} checked={isOpen} disabled={locked} onChange={toggleOpen} />
        </span>
      </div>
      {area.actions.length > 0 ? (
        <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-divider pt-2.5 sm:grid-cols-2">
          {area.actions.map((action) => (
            <Checkbox
              key={action.permission}
              label={action.label}
              checked={held.has(action.permission)}
              disabled={locked}
              onChange={(event) => toggleAction(action.permission, event.target.checked)}
            />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function DepartmentDialog({
  propertyId,
  department,
  areas,
  onClose,
  onSaved,
}: {
  propertyId: string;
  department: Department | null;
  areas: PermissionArea[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(department?.name ?? '');
  const [description, setDescription] = useState(department?.description ?? '');
  const [held, setHeld] = useState<Set<string>>(() => new Set(department?.permissions ?? ['dashboard.read']));
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = department?.isSystem ?? false;

  const errors = {
    name: name.trim().length < 2 ? 'Enter the department name.' : undefined,
    access: !locked && openAreas(areas, held).length === 0 ? 'Let the department open at least one area.' : undefined,
  };

  const everything = () => new Set(areas.flatMap((area) => [area.open, ...area.actions.map((action) => action.permission)]));

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.access) return;
    setSaving(true);
    setError(null);
    try {
      const body = { name: name.trim(), description: description.trim(), ...(locked ? {} : { permissions: [...held] }) };
      if (department) await departmentApi.update(propertyId, department.id, body);
      else await departmentApi.create(propertyId, { ...body, permissions: [...held] });
      toast(department ? 'Department updated' : 'Department added', {
        detail: department?.staffCount ? `${body.name}: its ${department.staffCount} staff see the change on their next click.` : `${body.name} can now be chosen for this property's staff.`,
        tone: 'success',
      });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={department ? `Edit ${department.name}` : 'Add a department'}
      subtitle="Staff in this department see only the areas switched on here, and can do only the actions ticked."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}>
            {saving ? 'Saving…' : department ? 'Save changes' : 'Add department'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 py-2">
        <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
          <Field label="Department name" required error={attempted ? errors.name : undefined}>
            <TextField autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="e.g. Night Desk" />
          </Field>
          <Field label="Description" hint="Shown to whoever places staff in it.">
            <TextArea value={description} maxLength={200} rows={2} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-body font-bold text-ink">What this department can see and do</h3>
          {!locked ? (
            <span className="flex gap-2">
              <Button variant="ghost" type="button" onClick={() => setHeld(everything())}>
                Allow everything
              </Button>
              <Button variant="ghost" type="button" onClick={() => setHeld(new Set())}>
                Clear
              </Button>
            </span>
          ) : null}
        </div>
        {locked ? (
          <p className="rounded-xl border border-info-border bg-info-bg p-3 text-label text-info-text">
            {department?.name} always has every area and action, so each property keeps someone who can run it.
          </p>
        ) : null}
        {attempted && errors.access ? (
          <p role="alert" className="text-label text-danger-text">
            {errors.access}
          </p>
        ) : null}
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {areas.map((area) => (
            <AreaRow key={area.key} area={area} held={held} locked={locked} onChange={setHeld} />
          ))}
        </ul>

        {error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

type Dialog = { kind: 'none' } | { kind: 'edit'; department: Department | null } | { kind: 'delete'; department: Department };

/**
 * Super Super Admin and Relationship Managers only: this property's departments and what each may see and do.
 * Owners and the property's own staff never see this; they only place people in a department.
 */
export function DepartmentsPanel({ propertyId }: { propertyId: string }) {
  const resource = useApiResource(() => Promise.all([departmentApi.list(propertyId), departmentApi.areas()]), [propertyId]);
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const [deleting, setDeleting] = useState(false);
  const [list, areas] = resource.data ?? [null, null];

  const close = () => setDialog({ kind: 'none' });
  const saved = () => {
    close();
    resource.refresh();
  };

  const remove = async (department: Department) => {
    setDeleting(true);
    try {
      await departmentApi.remove(propertyId, department.id);
      toast('Department deleted', { detail: `${department.name} can no longer be chosen for staff.`, tone: 'success' });
      saved();
    } catch (cause) {
      toast('Could not delete the department', { detail: displayError(cause), tone: 'danger' });
      close();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card>
      <CardTitle
        title="Departments"
        subtitle="This property's staff are each placed in one of these, and see only the screens and actions their department allows."
        icon={Lucide.Network}
        action={
          <Button variant="primary" onClick={() => setDialog({ kind: 'edit', department: null })} icon={<Lucide.Plus size={14} />} disabled={!areas}>
            Add department
          </Button>
        }
      />

      {!list && resource.loading ? (
        <CardSkeleton lines={5} label="Loading departments" />
      ) : resource.error && !list ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the departments: {resource.error}
        </p>
      ) : list && areas ? (
        <ul className={`mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3 ${resource.loading ? 'opacity-60' : ''}`} aria-busy={resource.loading}>
          {list.map((department) => {
            const held = new Set(department.permissions);
            const visible = openAreas(areas, held);
            const actions = actionCount(areas, held);
            return (
              <li key={department.id} className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 text-body font-bold text-ink">
                      {department.name}
                      {department.isSystem ? (
                        <Badge tone="info" size="sm">
                          Full access
                        </Badge>
                      ) : null}
                    </h3>
                    {department.description ? <p className="mt-0.5 text-label text-ink-secondary">{department.description}</p> : null}
                  </div>
                  <span className="flex flex-none gap-1">
                    <IconButton title={`Edit ${department.name}`} aria-label={`Edit ${department.name}`} onClick={() => setDialog({ kind: 'edit', department })}>
                      <Lucide.Pencil size={14} />
                    </IconButton>
                    {!department.isSystem ? (
                      <IconButton title={`Delete ${department.name}`} aria-label={`Delete ${department.name}`} onClick={() => setDialog({ kind: 'delete', department })}>
                        <Lucide.Trash2 size={14} />
                      </IconButton>
                    ) : null}
                  </span>
                </div>
                <p className="tnum text-label text-ink-secondary">
                  {department.staffCount === 1 ? '1 staff member' : `${department.staffCount} staff members`} · {visible.length} of {areas.length} areas · {actions}{' '}
                  {actions === 1 ? 'action' : 'actions'}
                </p>
                {visible.length > 0 ? (
                  <ul className="flex flex-wrap gap-1.5" aria-label={`Areas ${department.name} can open`}>
                    {visible.map((area) => (
                      <li key={area.key}>
                        <Badge tone="neutral" size="sm">
                          {area.label}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-label text-warning-text">Opens no area yet: its staff see nothing until you allow some.</p>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {dialog.kind === 'edit' && areas ? <DepartmentDialog propertyId={propertyId} department={dialog.department} areas={areas} onClose={close} onSaved={saved} /> : null}
      {dialog.kind === 'delete' ? (
        <ConfirmDialog
          open
          danger
          autoClose={false}
          busy={deleting}
          onClose={close}
          onConfirm={() => remove(dialog.department)}
          title={`Delete ${dialog.department.name}?`}
          body={
            dialog.department.staffCount > 0
              ? `${dialog.department.name} still has staff. Move them to another department first.`
              : `${dialog.department.name} can no longer be chosen for this property's staff.`
          }
          confirmLabel="Delete department"
        />
      ) : null}
    </Card>
  );
}
