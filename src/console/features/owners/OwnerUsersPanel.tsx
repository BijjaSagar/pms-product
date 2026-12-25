import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { CredentialsDialog } from '../../../shared/components/ui/CredentialsDialog';
import type { Credentials } from '../../../shared/components/ui/CredentialsDialog';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Avatar, Badge, TableContainer } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, TextField } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import type { PersonRow } from '../../../shared/services/ownerApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AddPersonDialog({ ownerId, onClose, onCreated }: { ownerId: string; onClose: () => void; onCreated: (credentials: Credentials) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = {
    name: name.trim().length < 2 ? "Enter the user's full name." : undefined,
    email: !EMAIL.test(email.trim()) ? 'Enter a valid email address.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.email) return;
    setSaving(true);
    setError(null);
    try {
      const created = await ownerApi.addPerson(ownerId, { name: name.trim(), email: email.trim() });
      onCreated({ name: created.name, email: created.email, password: created.temporaryPassword });
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a user"
      subtitle="They can see and manage every property of this company"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Adding…' : 'Add user'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-2 gap-y-2 py-2 sm:grid-cols-2">
        <Field label="Full name" required error={attempted ? errors.name : undefined}>
          <TextField autoFocus value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Email address" required error={attempted ? errors.email : undefined}>
          <TextField type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </Field>
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** The people who can sign in for one owner company. At least one of them always stays switched on. */
export function OwnerUsersPanel({ ownerId, title }: {
  ownerId: string;
  /** The page's title when the list is a page of its own; without it the list stands in a dialog. */
  title?: string;
}) {
  const users = useApiResource(() => ownerApi.users(ownerId), [ownerId]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  const toggle = async (person: PersonRow, isActive: boolean) => {
    setBusy(person.id);
    try {
      await ownerApi.updatePerson(ownerId, person.id, { isActive });
      toast(isActive ? 'Switched on' : 'Switched off', { detail: person.name, tone: 'success' });
      users.refresh();
    } catch (cause) {
      toast('Could not save the change', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const reset = async (person: PersonRow) => {
    setBusy(person.id);
    try {
      const { temporaryPassword } = await ownerApi.resetPassword(ownerId, person.id);
      setCredentials({ name: person.name, email: person.email, password: temporaryPassword });
    } catch (cause) {
      toast('Could not reset the password', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const list = users.data;
  const note = 'Everyone here can sign in and sees all of the company’s properties';
  const add = (
    <Button variant="primary" onClick={() => setAdding(true)} icon={<Lucide.UserPlus size={16} />}>
      Add user
    </Button>
  );
  return (
    <div className="pms-page">
      {title ? <PageHeader title={title} subtitle={note} action={add} /> : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-label text-ink-secondary">{note}</p>
          {add}
        </div>
      )}

      {!list && users.loading ? (
        <CardSkeleton lines={3} label="Loading users" />
      ) : users.error && !list ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the users: {users.error}
        </p>
      ) : list ? (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>User</TableHeaderCell>
                <TableHeaderCell>Active</TableHeaderCell>
                <TableHeaderCell className="text-right">Action</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((person) => (
                <TableRow key={person.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <Avatar name={person.name} size={24} />
                      <span className="pms-pair">
                        <span className="flex items-center gap-2 text-body font-medium text-ink">
                          {person.name}
                          {person.mustChangePassword ? (
                            <Badge tone="warning">
                              Password pending
                            </Badge>
                          ) : null}
                        </span>
                        <span className="truncate text-label text-ink-secondary">{person.email}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <Switch label={`${person.name} can sign in`} checked={person.isActive} disabled={busy === person.id} onChange={(next) => void toggle(person, next)} />
                  </TableCell>
                  <TableCell className="text-right">
                    <IconButton title={`Reset the password of ${person.name}`} aria-label={`Reset the password of ${person.name}`} disabled={busy === person.id} onClick={() => void reset(person)}>
                      <Lucide.KeyRound size={16} />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}

      {adding ? (
        <AddPersonDialog
          ownerId={ownerId}
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            setCredentials(created);
            users.refresh();
          }}
        />
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}
