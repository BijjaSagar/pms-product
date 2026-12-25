import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { CredentialsDialog } from '../../../shared/components/ui/CredentialsDialog';
import type { Credentials } from '../../../shared/components/ui/CredentialsDialog';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { Badge, Card, TableContainer } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import type { OwnerRow } from '../../../shared/services/ownerApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { ManagerSelect, NO_MANAGER } from './ManagerSelect';
import { OwnerUsersPanel } from './OwnerUsersPanel';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function CreateOwnerDialog({ canPickManager, onClose, onCreated }: { canPickManager: boolean; onClose: () => void; onCreated: (credentials: Credentials) => void }) {
  const [name, setName] = useState('');
  const [personName, setPersonName] = useState('');
  const [email, setEmail] = useState('');
  const [rmId, setRmId] = useState(NO_MANAGER);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = {
    name: name.trim().length < 2 ? 'Enter the owner company name.' : undefined,
    personName: personName.trim().length < 2 ? "Enter the person's full name." : undefined,
    email: !EMAIL.test(email.trim()) ? 'Enter a valid email address.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.personName || errors.email) return;
    setSaving(true);
    setError(null);
    try {
      const created = await ownerApi.create({
        name: name.trim(),
        person: { name: personName.trim(), email: email.trim() },
        ...(canPickManager ? { rmId: rmId || null } : {}),
      });
      onCreated({ name: created.person.name, email: created.person.email, password: created.person.temporaryPassword });
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add an owner"
      subtitle="An owner is a company that owns properties. Add the first person who will sign in for it"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Adding…' : 'Add owner'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-2 gap-y-2 py-2 sm:grid-cols-2">
        <Field label="Owner company" required error={attempted ? errors.name : undefined} className="sm:col-span-2">
          <TextField autoFocus value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="First person's name" required error={attempted ? errors.personName : undefined}>
          <TextField value={personName} maxLength={150} onChange={(e) => setPersonName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Their email address" required error={attempted ? errors.email : undefined}>
          <TextField type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Field>
        {canPickManager ? (
          <div className="sm:col-span-2">
            <ManagerSelect value={rmId} onChange={setRmId} />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function EditOwnerDialog({ owner, canPickManager, onClose, onSaved }: { owner: OwnerRow; canPickManager: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(owner.name);
  const [isActive, setIsActive] = useState(owner.isActive);
  const [rmId, setRmId] = useState(owner.rmId ?? NO_MANAGER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameError = name.trim().length < 2 ? 'Enter the owner company name.' : undefined;

  const save = async () => {
    if (nameError) return;
    setSaving(true);
    setError(null);
    try {
      await ownerApi.update(owner.id, {
        name: name.trim(),
        isActive,
        ...(canPickManager && rmId !== (owner.rmId ?? NO_MANAGER) ? { rmId: rmId || null } : {}),
      });
      toast('Owner saved', { detail: name.trim(), tone: 'success' });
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
      title={`Edit ${owner.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 py-2">
        <Field label="Owner company" required error={nameError}>
          <TextField autoFocus value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        {canPickManager ? <ManagerSelect value={rmId} onChange={setRmId} /> : null}
        <div className="pms-panel flex items-center justify-between gap-2">
          <span>
            <span className="block text-body font-medium text-ink">Switched on</span>
            <span className="block text-label text-ink-secondary">Off stops its users and the staff of all its properties from signing in.</span>
          </span>
          <Switch label="Owner switched on" checked={isActive} onChange={setIsActive} />
        </div>
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

type Dialog = { kind: 'none' } | { kind: 'create' } | { kind: 'edit'; owner: OwnerRow } | { kind: 'users'; owner: OwnerRow };

/** The Super Super Admin's owners, or a Relationship Manager's own. */
export function OwnersPage() {
  const { isSuperAdmin } = useAuth();
  const owners = useApiResource(() => ownerApi.list(), []);
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const list = owners.data;
  const close = () => setDialog({ kind: 'none' });

  return (
    <div className="pms-page">
      <PageHeader
        title="Owners"
        subtitle={isSuperAdmin ? 'Companies that own properties, and the manager looking after each' : 'The owner companies you look after'}
        action={
          <Button variant="primary" onClick={() => setDialog({ kind: 'create' })} icon={<Lucide.Plus size={16} />}>
            Add owner
          </Button>
        }
      />
      <Card>
      {!list && owners.loading ? (
        <CardSkeleton lines={5} label="Loading owners" />
      ) : owners.error && !list ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the owners: {owners.error}
        </p>
      ) : list && list.length === 0 ? (
        <OpsEmpty icon={Lucide.Briefcase} title="No owners yet" hint="Add an owner company to get started. They add their own properties" />
      ) : list ? (
        <TableContainer busy={owners.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Owner</TableHeaderCell>
                  {isSuperAdmin ? <TableHeaderCell>Manager</TableHeaderCell> : null}
                  <TableHeaderCell>Properties</TableHeaderCell>
                  <TableHeaderCell>Users</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((owner) => (
                  <TableRow key={owner.id}>
                    <TableCell>
                      <span className="flex items-center gap-2 text-label font-medium text-ink">
                        {owner.name}
                        {!owner.isActive ? (
                          <Badge tone="neutral">
                            Off
                          </Badge>
                        ) : null}
                      </span>
                    </TableCell>
                    {isSuperAdmin ? <TableCell className="text-ink-secondary">{owner.rmName ?? 'None (direct)'}</TableCell> : null}
                    <TableCell className="tnum text-ink-secondary">{owner.propertyCount}</TableCell>
                    <TableCell className="tnum text-ink-secondary">{owner.peopleCount}</TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center justify-end gap-2">
                        <IconButton title={`Users of ${owner.name}`} aria-label={`Users of ${owner.name}`} onClick={() => setDialog({ kind: 'users', owner })}>
                          <Lucide.Users size={16} />
                        </IconButton>
                        <IconButton title={`Edit ${owner.name}`} aria-label={`Edit ${owner.name}`} onClick={() => setDialog({ kind: 'edit', owner })}>
                          <Lucide.Pencil size={16} />
                        </IconButton>
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
      ) : null}

      {dialog.kind === 'create' ? (
        <CreateOwnerDialog
          canPickManager={isSuperAdmin}
          onClose={close}
          onCreated={(created) => {
            close();
            setCredentials(created);
            owners.refresh();
          }}
        />
      ) : null}
      {dialog.kind === 'edit' ? (
        <EditOwnerDialog
          owner={dialog.owner}
          canPickManager={isSuperAdmin}
          onClose={close}
          onSaved={() => {
            close();
            owners.refresh();
          }}
        />
      ) : null}
      {dialog.kind === 'users' ? (
        <Modal
          open
          wide
          onClose={() => {
            close();
            owners.refresh();
          }}
          title={`${dialog.owner.name} · users`}
          subtitle="Who can sign in for this owner company"
          footer={
            <Button
              variant="primary"
              onClick={() => {
                close();
                owners.refresh();
              }}
            >
              Done
            </Button>
          }
        >
          <div className="py-2">
            <OwnerUsersPanel ownerId={dialog.owner.id} />
          </div>
        </Modal>
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
      </Card>
    </div>
  );
}
