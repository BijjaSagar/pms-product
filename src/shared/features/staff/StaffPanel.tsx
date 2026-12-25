import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../components/feedback/Skeleton';
import { CredentialsDialog } from '../../components/ui/CredentialsDialog';
import type { Credentials } from '../../components/ui/CredentialsDialog';
import { Field, Switch } from '../../components/ui/controls';
import { Avatar, Badge, TableContainer, Card, CardTitle } from '../../components/ui/display';
import { Modal } from '../../components/ui/overlays';
import { Button, IconButton, SelectField, TextField } from '../../components/ui/primitives';
import { displayError } from '../../services/errors';
import { staffApi } from '../../services/staffApi';
import type { StaffRole, StaffRow } from '../../services/staffApi';
import { useApiResource } from '../../services/useApiResource';
import { toast } from '../../utils/toast';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../components/ui/table';
import { EmptyNote } from '../../components/ui/ops';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AddStaffDialog({ api, propertyId, roles, onClose, onCreated }: { api: typeof staffApi; propertyId: string; roles: StaffRole[]; onClose: () => void; onCreated: (credentials: Credentials) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(roles.find((r) => r.key === 'FRONT_OFFICE')?.key ?? roles[0]?.key ?? '');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = {
    name: name.trim().length < 2 ? "Enter the person's full name." : undefined,
    email: !EMAIL.test(email.trim()) ? 'Enter a valid email address.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.email) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.create(propertyId, { name: name.trim(), email: email.trim(), role });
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
      title="Add a person"
      subtitle="They sign in with the email and a temporary password you hand over"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Adding…' : 'Add person'}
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
        <Field label="Department role" required className="sm:col-span-2" hint="What they can see and do follows from this role">
          <SelectField value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </SelectField>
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

/** The calls the panel makes; the POS team uses the same screen against its own, narrower, endpoints. */
type TeamApi = typeof staffApi;

/**
 * The people of one property and their department roles. A property always keeps at least one active
 * Property Admin; the server refuses a change that would leave none.
 */
export function StaffPanel({ propertyId, title = 'People', subtitle, api = staffApi, onChanged }: { propertyId: string; title?: string; subtitle?: string; api?: TeamApi; onChanged?: () => void }) {
  const staff = useApiResource(() => api.list(propertyId), [propertyId]);
  const roles = useApiResource(() => api.roles(propertyId), [propertyId]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  const change = async (person: StaffRow, body: { role?: string; isActive?: boolean }) => {
    setBusy(person.id);
    try {
      await api.update(propertyId, person.id, body);
      toast('Saved', { detail: person.name, tone: 'success' });
      staff.refresh();
      onChanged?.();
    } catch (cause) {
      toast('Could not save the change', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const reset = async (person: StaffRow) => {
    setBusy(person.id);
    try {
      const { temporaryPassword } = await api.resetPassword(propertyId, person.id);
      setCredentials({ name: person.name, email: person.email, password: temporaryPassword });
    } catch (cause) {
      toast('Could not reset the password', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const list = staff.data;
  return (
    <Card>
      <CardTitle
        title={title}
        subtitle={subtitle}
        action={
          <Button variant="primary" onClick={() => setAdding(true)} disabled={!roles.data?.length} icon={<Lucide.UserPlus size={16} />}>
            Add person
          </Button>
        }
      />

      {!list && staff.loading ? (
        <CardSkeleton lines={4} label="Loading the team" />
      ) : staff.error && !list ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the team: {staff.error}
        </p>
      ) : list ? (
        <TableContainer busy={staff.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Person</TableHeaderCell>
                  <TableHeaderCell>Department role</TableHeaderCell>
                  <TableHeaderCell>Active</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.length === 0 ? <TableRow><TableCell colSpan={4}><EmptyNote>No one is added yet</EmptyNote></TableCell></TableRow> : null}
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
                      <SelectField
                        aria-label={`Department role of ${person.name}`}
                        value={person.role}
                        disabled={busy === person.id}
                        onChange={(e) => void change(person, { role: e.target.value })}
                      >
                        {(roles.data ?? [{ key: person.role, label: person.roleLabel }]).map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </SelectField>
                    </TableCell>
                    <TableCell>
                      <Switch label={`${person.name} can sign in`} checked={person.isActive} disabled={busy === person.id} onChange={(next) => void change(person, { isActive: next })} />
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

      {adding && roles.data ? (
        <AddStaffDialog
          api={api}
          propertyId={propertyId}
          roles={roles.data}
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            setCredentials(created);
            staff.refresh();
            onChanged?.();
          }}
        />
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </Card>
  );
}
