import * as Lucide from 'lucide-react';
import { useState } from 'react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { auditLogApi } from '../../../shared/services/auditLogApi';
import type { AuditRow } from '../../../shared/services/auditLogApi';
import { useApiResource } from '../../../shared/services/useApiResource';

const WHO: Record<string, string> = { SUPER_ADMIN: 'Super Super Admin', RM: 'Relationship Manager', OWNER: 'Owner', STAFF: 'Staff', POS: 'Point of sale', UNKNOWN: 'Not signed in' };

const VERBS: Record<string, string> = {
  create: 'Created',
  update: 'Changed',
  delete: 'Deleted',
  'reset-password': 'Reset the password of',
};

const THINGS: Record<string, string> = {
  user: 'a user',
  // Entries written before relationship managers became a role of users.
  'relationship-manager': 'a relationship manager',
  owner: 'an owner',
  'owner-person': 'a person of an owner',
  property: 'a property',
  staff: 'a team member',
  department: 'a department',
};

/** "owner.create" as a sentence fragment: "Created an owner". Platform actions read the same without their prefix. */
function sentence(row: AuditRow): string {
  const [thing = '', verb = ''] = row.action.replace(/^platform\./, '').split('.');
  // Only the account and property actions have a sentence; everything else reads as its own name (e.g. "auth.login").
  return row.action.split('.').length === 2 && VERBS[verb] && THINGS[thing] ? `${VERBS[verb]} ${THINGS[thing]}` : row.action;
}

/** The thing that was changed, taken from the details the server kept (a name, never a password). */
function subject(row: AuditRow): string {
  const name = row.detail?.name;
  return typeof name === 'string' ? name : '';
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** One value as text: objects and lists as indented JSON, so nothing the server kept is hidden. */
const show = (value: unknown): string => (value === null || value === undefined ? '—' : typeof value === 'string' ? value : JSON.stringify(value, null, 2));

/** The fields that differ between the record before and after, with both values. */
function changedFields(detail: Record<string, unknown>): Array<{ field: string; before: unknown; after: unknown }> {
  const before = isObject(detail.before) ? detail.before : null;
  const after = isObject(detail.after) ? detail.after : null;
  if (!before && !after) return [];
  const named = Array.isArray(detail.changed) ? detail.changed.map(String) : null;
  const fields = named ?? [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return fields.map((field) => ({ field, before: before?.[field], after: after?.[field] }));
}

/** Everything the entry holds: what changed (before to after), then the rest of the detail as recorded. */
function DetailView({ detail }: { detail: Record<string, unknown> }) {
  const changed = changedFields(detail);
  const rest = Object.entries(detail).filter(([key]) => !(changed.length > 0 && ['before', 'after', 'changed'].includes(key)));
  return (
    <div className="space-y-3 text-label text-ink">
      {changed.length > 0 ? (
        <TableContainer>
          <table className="pms-table w-full text-left">
            <thead>
              <tr>
                <th>FIELD</th>
                <th>BEFORE</th>
                <th>AFTER</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((row) => (
                <tr key={row.field}>
                  <td className="whitespace-nowrap font-semibold">{row.field}</td>
                  <td><pre className="whitespace-pre-wrap break-words font-sans text-ink-secondary">{show(row.before)}</pre></td>
                  <td><pre className="whitespace-pre-wrap break-words font-sans">{show(row.after)}</pre></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableContainer>
      ) : null}
      {rest.length > 0 ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
          {rest.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="font-semibold text-ink-secondary">{key}</dt>
              <dd><pre className="whitespace-pre-wrap break-words font-sans">{show(value)}</pre></dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function AuditRowView({ row }: { row: AuditRow }) {
  const [open, setOpen] = useState(false);
  const hasDetail = row.detail !== null && Object.keys(row.detail).length > 0;
  return (
    <>
      <tr>
        <td className="whitespace-nowrap text-label text-ink-secondary">{when(row.createdAt)}</td>
        <td>
          <span className="block text-label font-semibold text-ink">{row.actorName}</span>
          <Badge tone="neutral" size="sm">
            {WHO[row.actorType] ?? row.actorType}
          </Badge>
        </td>
        <td className="text-label text-ink">
          {sentence(row)}
          {subject(row) ? <span className="font-semibold"> · {subject(row)}</span> : null}
        </td>
        <td className="text-right">
          {hasDetail ? (
            <button type="button" className="pms-btn-ghost" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? 'Hide' : 'Details'}
            </button>
          ) : null}
        </td>
      </tr>
      {open && row.detail ? (
        <tr>
          <td colSpan={4}>
            <DetailView detail={row.detail} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Who created, changed or switched off whom. Each person sees the part of the chain they are responsible for. */
export function AuditPage() {
  const audit = useApiResource(() => auditLogApi.list({ limit: 200 }), []);
  const list = audit.data;

  return (
    <Card>
      <CardTitle title="Audit trail" subtitle="Every change with its full before and after, newest first. Open Details on a row." icon={Lucide.History} />
      {!list && audit.loading ? (
        <CardSkeleton lines={6} label="Loading the audit trail" />
      ) : audit.error && !list ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the audit trail: {audit.error}
        </p>
      ) : list && list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Lucide.History size={28} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">Nothing recorded yet</p>
          <p className="text-label text-ink-secondary">Creating or changing owners, properties and users shows up here.</p>
        </div>
      ) : list ? (
        <div className="mt-3">
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>WHEN</th>
                  <th>WHO</th>
                  <th>WHAT</th>
                  <th>
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((row) => (
                  <AuditRowView key={row.id} row={row} />
                ))}
              </tbody>
            </table>
          </TableContainer>
        </div>
      ) : null}
    </Card>
  );
}
