import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { CredentialsDialog } from '../../../shared/components/ui/CredentialsDialog';
import type { Credentials } from '../../../shared/components/ui/CredentialsDialog';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { Avatar, Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextField } from '../../../shared/components/ui/primitives';
import type { UserRoleKey } from '../../../shared/services/authApi';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import type { OwnerRow } from '../../../shared/services/ownerApi';
import { ASSIGNABLE_ROLES, userApi } from '../../../shared/services/userApi';
import type { AssignableRole, NewUserInput, UserRow } from '../../../shared/services/userApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { ManagerSelect, NO_MANAGER } from '../owners/ManagerSelect';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_LIMIT = '10';
const ALL_ROLES = '';
/** The company choice that starts a new owner company instead of joining one. */
const NEW_COMPANY = '__new__';

const ROLE_FILTERS: ReadonlyArray<{ value: UserRoleKey | typeof ALL_ROLES; label: string }> = [
  { value: ALL_ROLES, label: 'All roles' },
  { value: 'SUPER_ADMIN', label: 'Super super admin' },
  { value: 'RM', label: 'Relationship managers' },
  { value: 'OWNER', label: 'Owners' },
  { value: 'SUPPORT', label: 'Support' },
  { value: 'STAFF', label: 'Property staff' },
  { value: 'POS', label: 'POS' },
];

/** Where a role's people are looked after, for the roles this screen does not change itself. */
const MANAGED_IN: Partial<Record<UserRoleKey, string>> = {
  STAFF: "Managed in the property's team",
  SUPER_ADMIN: 'Platform owner',
  SUPPORT: 'Works the support tickets',
};

const roleTone = (role: UserRoleKey) => (role === 'RM' || role === 'SUPPORT' ? 'info' : role === 'SUPER_ADMIN' ? 'success' : 'neutral');

/** Adds a user with a role, or edits one: a Relationship Manager's limit, or an Owner's manager. */
function UserDialog({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: (credentials?: Credentials) => void }) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AssignableRole>('RM');
  const [limit, setLimit] = useState(String(user?.maxOwners ?? DEFAULT_LIMIT));
  const [company, setCompany] = useState(NEW_COMPANY);
  const [companyName, setCompanyName] = useState('');
  const [rmId, setRmId] = useState(user?.rmId ?? NO_MANAGER);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveRole = user?.role ?? role;
  const isManager = effectiveRole === 'RM';
  const isOwner = effectiveRole === 'OWNER';
  const isSupport = effectiveRole === 'SUPPORT';
  const joiningCompany = isOwner && !user && company !== NEW_COMPANY;
  // Only a new company is given its manager here; an existing one keeps the manager it has.
  const companies = useApiResource(() => (user ? Promise.resolve<OwnerRow[]>([]) : ownerApi.list()), []);
  const max = Number(limit);
  const errors = {
    name: name.trim().length < 2 ? "Enter the person's full name." : undefined,
    email: !user && !EMAIL.test(email.trim()) ? 'Enter a valid email address.' : undefined,
    limit: isManager && (!Number.isInteger(max) || max < 1 || max > 1000) ? 'Use a whole number from 1 to 1000.' : undefined,
    companyName: isOwner && !user && !joiningCompany && companyName.trim().length < 2 ? 'Enter the owner company name.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.name || errors.email || errors.limit || errors.companyName) return;
    setSaving(true);
    setError(null);
    try {
      if (user) {
        const managerChanged = isOwner && rmId !== (user.rmId ?? NO_MANAGER);
        await userApi.update(user.id, {
          name: name.trim(),
          ...(isManager ? { maxOwners: max } : {}),
          ...(managerChanged ? { rmId: rmId || null } : {}),
        });
        toast('User saved', { detail: name.trim(), tone: 'success' });
        onSaved();
      } else {
        const person = { name: name.trim(), email: email.trim() };
        const input: NewUserInput = isSupport
          ? { ...person, role: 'SUPPORT' }
          : isManager
            ? { ...person, role: 'RM', maxOwners: max }
            : joiningCompany
              ? { ...person, role: 'OWNER', ownerId: company }
              : { ...person, role: 'OWNER', companyName: companyName.trim(), rmId: rmId || null };
        const created = await userApi.create(input);
        onSaved({ name: created.name, email: created.email, password: created.temporaryPassword });
      }
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={user ? `Edit ${user.name}` : 'Add a user'}
      subtitle={user ? undefined : 'They sign in with the email and a temporary password you hand over.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : <Lucide.Check size={16} />}>
            {saving ? 'Saving…' : user ? 'Save changes' : 'Add user'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-4 py-2 sm:grid-cols-2">
        <Field label="Full name" required error={attempted ? errors.name : undefined}>
          <TextField autoFocus value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        {user ? (
          <Field label="Email address" hint="The sign-in email cannot be changed.">
            <TextField value={user.email} disabled readOnly />
          </Field>
        ) : (
          <Field label="Email address" required error={attempted ? errors.email : undefined}>
            <TextField type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Field>
        )}
        <Field label="Role" required hint={user ? 'A role is set when the user is created.' : 'What this person is responsible for.'}>
          {user ? (
            <TextField value={user.roleLabel} disabled readOnly />
          ) : (
            <SelectField value={role} onChange={(e) => setRole(e.target.value as AssignableRole)}>
              {ASSIGNABLE_ROLES.map((option) => (
                <option key={option.role} value={option.role}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          )}
        </Field>
        {isManager ? (
          <Field
            label="Owners they may look after"
            required
            error={attempted ? errors.limit : undefined}
            hint={user ? `They look after ${user.ownerCount ?? 0} now; the limit cannot go below that.` : 'Ten is the usual number.'}
          >
            <TextField inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} autoComplete="off" />
          </Field>
        ) : null}

        {isOwner && user ? (
          <>
            <Field label="Owner company" hint="Other users of this company are changed from their own rows.">
              <TextField value={user.scopeName ?? ''} disabled readOnly />
            </Field>
            <div className="sm:col-span-2">
              <ManagerSelect value={rmId} onChange={setRmId} hint="Applies to the whole company, not only this person." />
            </div>
          </>
        ) : null}
        {isOwner && !user ? (
          <>
            <Field label="Owner company" required hint="Start a new company, or add this person to one that exists.">
              <SelectField value={company} onChange={(e) => setCompany(e.target.value)} disabled={!companies.data}>
                <option value={NEW_COMPANY}>New company…</option>
                {(companies.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </Field>
            {joiningCompany ? null : (
              <Field label="New company name" required error={attempted ? errors.companyName : undefined}>
                <TextField value={companyName} maxLength={150} onChange={(e) => setCompanyName(e.target.value)} autoComplete="off" />
              </Field>
            )}
            <div className="sm:col-span-2">
              {joiningCompany ? (
                <p className="text-label text-ink-secondary">This person shares the company's manager. Change it from the row of any of its users.</p>
              ) : (
                <ManagerSelect value={rmId} onChange={setRmId} />
              )}
            </div>
          </>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

type Dialog = { kind: 'none' } | { kind: 'edit'; user: UserRow | null };

/** What the Relationship column says: how full a manager is, or who looks after an owner. */
function relationship(user: UserRow): string {
  if (user.role === 'RM' && user.ownerCount !== null && user.maxOwners !== null) return `${user.ownerCount} of ${user.maxOwners} owners`;
  if (user.role === 'OWNER') return user.rmName ? `Managed by ${user.rmName}` : 'No manager (platform)';
  return '—';
}

/** Super Super Admin only: everyone who can sign in, with the role each holds. The Relationship Manager and Owner roles are handed out here. */
export function UsersPage() {
  const [role, setRole] = useState<UserRoleKey | typeof ALL_ROLES>(ALL_ROLES);
  const users = useApiResource(() => userApi.list(role || undefined), [role]);
  const [dialog, setDialog] = useState<Dialog>({ kind: 'none' });
  const [busy, setBusy] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const list = users.data;
  const close = () => setDialog({ kind: 'none' });

  const toggle = async (user: UserRow, isActive: boolean) => {
    setBusy(user.id);
    try {
      await userApi.update(user.id, { isActive });
      toast(isActive ? 'Switched on' : 'Switched off', { detail: user.name, tone: 'success' });
      users.refresh();
    } catch (cause) {
      toast('Could not save the change', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const reset = async (user: UserRow) => {
    setBusy(user.id);
    try {
      const { temporaryPassword } = await userApi.resetPassword(user.id);
      setCredentials({ name: user.name, email: user.email, password: temporaryPassword });
    } catch (cause) {
      toast('Could not reset the password', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardTitle
        title="Users"
        subtitle="Everyone who can sign in, and the role each holds. Give someone the Relationship Manager role to let them look after owners, or the Owner role to let them run a company's properties."
        icon={Lucide.Users}
        action={
          <Button variant="primary" onClick={() => setDialog({ kind: 'edit', user: null })} icon={<Lucide.Plus size={16} />}>
            Add user
          </Button>
        }
      />

      <div className="mt-3 max-w-[260px]">
        <Field label="Show">
          <SelectField value={role} onChange={(e) => setRole(e.target.value as UserRoleKey | typeof ALL_ROLES)} aria-label="Filter users by role">
            {ROLE_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </SelectField>
        </Field>
      </div>

      {!list && users.loading ? (
        <CardSkeleton lines={4} label="Loading users" />
      ) : users.error && !list ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the users: {users.error}
        </p>
      ) : list && list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Lucide.Users size={28} className="text-ink-secondary" aria-hidden="true" />
          <p className="text-body font-medium text-ink">{role === 'RM' ? 'No relationship managers yet' : role === 'OWNER' ? 'No owners yet' : 'No users with this role'}</p>
          <p className="text-label text-ink-secondary">
            {role === 'RM'
              ? 'You can look after owners directly, or add a user with the Relationship Manager role to share the work.'
              : role === 'OWNER'
                ? 'Add a user with the Owner role to start a company. They add their own properties.'
                : 'Choose another role, or add a user.'}
          </p>
        </div>
      ) : list ? (
        <div className={`mt-3 ${users.loading ? 'opacity-60' : ''}`} aria-busy={users.loading}>
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Belongs to</th>
                  <th>Relationship</th>
                  <th>Active</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {list.map((user) => {
                  const changeable = user.role === 'RM' || user.role === 'OWNER' || user.role === 'SUPPORT';
                  return (
                    <tr key={user.id}>
                      <td>
                        <span className="flex items-center gap-3">
                          <Avatar name={user.name} size={32} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-2 text-label font-medium text-ink">
                              {user.name}
                              {user.mustChangePassword ? (
                                <Badge tone="warning" size="sm">
                                  Password pending
                                </Badge>
                              ) : null}
                            </span>
                            <span className="block truncate text-micro text-ink-secondary">{user.email}</span>
                          </span>
                        </span>
                      </td>
                      <td>
                        <Badge tone={roleTone(user.role)} size="sm">
                          {user.roleLabel}
                        </Badge>
                        {user.department ? <span className="mt-0.5 block text-micro text-ink-secondary">{user.department}</span> : null}
                      </td>
                      <td className="text-label text-ink-secondary">{user.scopeName ?? '—'}</td>
                      <td className="tnum text-label text-ink-secondary">{relationship(user)}</td>
                      <td>
                        {changeable ? (
                          <Switch label={`${user.name} can sign in`} checked={user.isActive} disabled={busy === user.id} onChange={(next) => void toggle(user, next)} />
                        ) : (
                          <Badge tone={user.isActive ? 'success' : 'neutral'} size="sm">
                            {user.isActive ? 'Active' : 'Off'}
                          </Badge>
                        )}
                      </td>
                      <td className="text-right">
                        {changeable ? (
                          <span className="inline-flex items-center justify-end gap-2">
                            <IconButton title={`Edit ${user.name}`} aria-label={`Edit ${user.name}`} onClick={() => setDialog({ kind: 'edit', user })}>
                              <Lucide.Pencil size={16} />
                            </IconButton>
                            <IconButton title={`Reset the password of ${user.name}`} aria-label={`Reset the password of ${user.name}`} disabled={busy === user.id} onClick={() => void reset(user)}>
                              <Lucide.KeyRound size={16} />
                            </IconButton>
                          </span>
                        ) : (
                          <span className="text-micro text-ink-secondary">{MANAGED_IN[user.role]}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        </div>
      ) : null}

      {dialog.kind === 'edit' ? (
        <UserDialog
          user={dialog.user}
          onClose={close}
          onSaved={(created) => {
            close();
            if (created) setCredentials(created);
            users.refresh();
          }}
        />
      ) : null}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
    </Card>
  );
}
