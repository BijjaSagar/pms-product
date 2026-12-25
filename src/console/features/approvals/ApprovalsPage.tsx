import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ActivationKeyDialog } from '../../../shared/components/ui/ActivationKeyDialog';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, TableContainer } from '../../../shared/components/ui/display';
import { Drawer, Modal } from '../../../shared/components/ui/overlays';
import { PropertyStatusBadge } from '../../../shared/components/ui/PropertyStatusBadge';
import { Button, SelectField, TextArea } from '../../../shared/components/ui/primitives';
import { approvalApi } from '../../../shared/services/approvalApi';
import type { ApprovalReview, ApprovalRow, IssuedKey } from '../../../shared/services/approvalApi';
import { displayError } from '../../../shared/services/errors';
import type { PropertyStatus } from '../../../shared/services/ownerApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { FilterChips, OpsEmpty } from '../../../shared/components/ui/ops';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate } from '../../../shared/utils/date';
import { useKept } from '../../../shared/navigation/address';

type Filter = 'PENDING_REVIEW' | 'PENDING_ACTIVATION' | 'REJECTED' | 'ALL';

const place = (p: { city: string; state: string | null; country: string }) => [p.city, p.state, p.country].filter(Boolean).join(', ');

/** What the dialog that shows a fresh key needs to name the property and its owner. */
interface ShownKey {
  propertyName: string;
  ownerName: string;
  key: string;
  expiresAt: string;
}

function RejectDialog({ review, onClose, onDone }: { review: ApprovalReview; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = reason.trim().length < 3 ? 'Say what the owner needs to change.' : undefined;

  const send = async () => {
    setAttempted(true);
    if (problem) return;
    setSaving(true);
    setError(null);
    try {
      await approvalApi.reject(review.id, reason.trim());
      toast('Sent back to the owner', { detail: `${review.name} can be changed and submitted again.`, tone: 'success' });
      onDone();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Send back to the owner"
      subtitle={`${review.name} · ${review.owner.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void send()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Sending…' : 'Send back'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 py-2">
        <Field label="What needs to change" required error={attempted ? problem : undefined} hint="The owner reads this on their Properties screen">
          <TextArea autoFocus rows={4} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** The whole property as submitted, and the decision: a manager for the owner, then the key. */
function ReviewDrawer({ propertyId, onClose, onChanged }: { propertyId: string; onClose: () => void; onChanged: () => void }) {
  const review = useApiResource(() => approvalApi.review(propertyId), [propertyId]);
  const data = review.data;
  const [rmId, setRmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [shown, setShown] = useState<ShownKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The owner's own manager is pre-selected; otherwise the platform owner must choose one.
  const chosen = rmId ?? data?.managers.find((m) => m.isCurrent)?.id ?? '';
  const pending = data?.status === 'PENDING_REVIEW';

  const reveal = (issued: IssuedKey) => {
    if (!data) return;
    setShown({ propertyName: data.name, ownerName: data.owner.name, key: issued.key, expiresAt: issued.expiresAt });
    onChanged();
  };

  const approve = async () => {
    if (!data || !chosen) return;
    setBusy(true);
    setError(null);
    try {
      reveal(await approvalApi.approve(data.id, chosen));
      toast('Property approved', { detail: 'Give the activation key to the owner.', tone: 'success' });
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const reissue = async () => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      reveal(await approvalApi.reissue(data.id));
      toast('New key issued', { detail: 'The earlier key no longer works.', tone: 'success' });
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  const closeKey = () => {
    setShown(null);
    onClose();
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={data?.name ?? 'Review property'}
        subtitle={data ? `${data.owner.name} · ${place(data)}` : undefined}
        footer={
          data && pending ? (
            <>
              <Button variant="secondary" onClick={() => setRejecting(true)} disabled={busy} icon={<Lucide.Undo2 size={16} />}>
                Send back
              </Button>
              <Button
                variant="primary"
                onClick={() => void approve()}
                disabled={busy || !chosen}
                icon={busy ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}
              >
                {busy ? 'Approving…' : 'Approve and generate key'}
              </Button>
            </>
          ) : data?.status === 'PENDING_ACTIVATION' ? (
            <Button variant="secondary" onClick={() => void reissue()} disabled={busy} icon={busy ? <Lucide.Loader2 size={16} className="animate-spin" /> : <Lucide.RefreshCw size={16} />}>
              Issue a new key
            </Button>
          ) : undefined
        }
      >
        {review.error && !data ? (
          <p role="alert" className="py-2 text-center text-label text-danger-text">
            Could not load this property: {review.error}
          </p>
        ) : !data ? (
          <CardSkeleton lines={6} label="Loading the property" />
        ) : (
          <div className="flex flex-col gap-2 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <PropertyStatusBadge status={data.status} />
              <span className="text-label text-ink-secondary">Submitted {showDate(data.submittedAt)}</span>
            </div>

            {data.status === 'REJECTED' && data.rejectionReason ? (
              <p className="pms-notice pms-notice-danger">
                <span className="font-medium">Sent back:</span> {data.rejectionReason}
              </p>
            ) : null}

            {data.status === 'PENDING_ACTIVATION' && data.key ? (
              <p className="pms-notice pms-notice-info">
                A key ending in <span className="font-mono font-semibold">{data.key.last4}</span> was issued and {data.key.expired ? 'has expired' : `works until ${showDate(data.key.expiresAt)}`}. It cannot be shown again; issue a
                new one if it was lost.
              </p>
            ) : null}

            <section aria-label="Property">
              <h3 className="mb-1 text-body font-semibold text-ink">Property</h3>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-2 text-label">
                {[
                  ['Name', data.name],
                  ['Short code', data.code],
                  ['Location', place(data)],
                  ['Currency', data.defaultCurrency],
                  ['Floors', String(data.numberOfFloors)],
                  ['Rooms', String(data.totalRooms)],
                ].map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-label text-ink-secondary">{term}</dt>
                    <dd className="font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section aria-label="Owner">
              <h3 className="mb-1 text-body font-semibold text-ink">Owner</h3>
              <p className="text-label font-medium text-ink">{data.owner.name}</p>
              <p className="text-label text-ink-secondary">{data.owner.rmName ? `Looked after by ${data.owner.rmName}` : 'No relationship manager yet'}</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {data.owner.people.map((person) => (
                  <li key={person.email} className="text-label text-ink-secondary">
                    {person.name} · {person.email}
                    {person.isActive ? '' : ' · switched off'}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="Room categories">
              <h3 className="mb-1 text-body font-semibold text-ink">Room categories ({data.categories.length})</h3>
              <div className="flex flex-wrap gap-2">
                {data.categories.map((category) => (
                  <Badge key={category.id} tone="neutral">
                    {category.name} · {category.roomCount} {category.roomCount === 1 ? 'room' : 'rooms'}
                  </Badge>
                ))}
              </div>
            </section>

            <section aria-label="Floors and rooms">
              <h3 className="mb-1 text-body font-semibold text-ink">Floors and rooms</h3>
              <div className="flex flex-col gap-2">
                {data.floors.map((floor) => (
                  <div key={floor.floor} className="pms-panel">
                    <p className="mb-1 text-label font-medium text-ink-secondary">
                      Floor {floor.floor} · {floor.rooms.length} {floor.rooms.length === 1 ? 'room' : 'rooms'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {floor.rooms.map((room) => (
                        <span key={room.roomNumber} title={room.category} className="rounded-control border border-border bg-subtle px-2 py-1 text-label font-medium text-ink">
                          {room.roomNumber} <span className="font-normal text-ink-secondary">{room.category}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {pending ? (
              <section aria-label="Relationship manager" className="pms-panel">
                <Field
                  label="Relationship manager for this owner"
                  required
                  hint={data.managers.length === 0 ? 'There is no relationship manager yet. Create one on Users first.' : 'Approving gives the owner this manager. A manager at their limit cannot be chosen.'}
                >
                  <SelectField value={chosen} onChange={(e) => setRmId(e.target.value)} disabled={busy || data.managers.length === 0}>
                    <option value="" disabled>
                      Choose a manager
                    </option>
                    {data.managers.map((manager) => (
                      <option key={manager.id} value={manager.id} disabled={!manager.hasRoom}>
                        {manager.name} ({manager.ownerCount}/{manager.maxOwners} owners){manager.isCurrent ? ' · current' : ''}
                        {manager.hasRoom ? '' : ' · full'}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              </section>
            ) : null}

            {error ? (
              <p role="alert" className="pms-notice pms-notice-danger">
                {error}
              </p>
            ) : null}
          </div>
        )}
      </Drawer>

      {rejecting && data ? (
        <RejectDialog
          review={data}
          onClose={() => setRejecting(false)}
          onDone={() => {
            setRejecting(false);
            onChanged();
            onClose();
          }}
        />
      ) : null}
      <ActivationKeyDialog issued={shown} onClose={closeKey} />
    </>
  );
}

const TAB_ORDER: Array<{ id: Filter; status: PropertyStatus | null; label: string }> = [
  { id: 'PENDING_REVIEW', status: 'PENDING_REVIEW', label: 'Awaiting review' },
  { id: 'PENDING_ACTIVATION', status: 'PENDING_ACTIVATION', label: 'Awaiting key' },
  { id: 'REJECTED', status: 'REJECTED', label: 'Sent back' },
  { id: 'ALL', status: null, label: 'All' },
];

/** SUPER_ADMIN only: properties that owners have submitted, the review of each, and the approval that issues its key. */
export function ApprovalsPage() {
  const queue = useApiResource(() => approvalApi.queue(), []);
  const [filter, setFilter] = useKept<Filter>('filter', 'PENDING_REVIEW');
  const [open, setOpen] = useState<string | null>(null);
  const rows: ApprovalRow[] | null = queue.data;

  const count = (status: PropertyStatus | null) => (rows ? rows.filter((row) => !status || row.status === status).length : 0);
  const shown = rows ? rows.filter((row) => filter === 'ALL' || row.status === filter) : [];

  return (
    <div className="pms-page">
      <PageHeader
        title="Approvals"
        subtitle="Review each submitted property, give its owner a manager and issue the activation key"
        action={
          <Button variant="secondary" onClick={queue.refresh} icon={<Lucide.RefreshCw size={16} />}>
            Refresh
          </Button>
        }
      />
      <FilterChips
        label="Approval status"
        value={filter}
        onChange={setFilter}
        options={TAB_ORDER.map((tab) => ({ id: tab.id, label: tab.label, count: count(tab.status) }))}
      />
      <Card>
      {!rows && queue.loading ? (
        <CardSkeleton lines={5} label="Loading approvals" />
      ) : queue.error && !rows ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the approvals: {queue.error}
        </p>
      ) : shown.length === 0 ? (
        <OpsEmpty icon={Lucide.CheckCircle2} title={filter === 'PENDING_REVIEW' ? 'Nothing is waiting for review' : 'Nothing here'} hint="Properties appear here when an owner submits them" />
      ) : (
        <TableContainer busy={queue.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Property</TableHeaderCell>
                  <TableHeaderCell>Owner</TableHeaderCell>
                  <TableHeaderCell>Rooms</TableHeaderCell>
                  <TableHeaderCell>Submitted</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <span className="block font-medium text-ink">{row.name}</span>
                      <span className="block text-label text-ink-secondary">{place(row)}</span>
                    </TableCell>
                    <TableCell>
                      <span className="block text-label text-ink">{row.ownerName}</span>
                      <span className="block text-label text-ink-secondary">{row.rmName ? `Manager: ${row.rmName}` : 'No manager yet'}</span>
                    </TableCell>
                    <TableCell className="tnum text-ink-secondary">
                      {row.roomCount} · {row.numberOfFloors} {row.numberOfFloors === 1 ? 'floor' : 'floors'}
                    </TableCell>
                    <TableCell className="text-ink-secondary">{showDate(row.submittedAt)}</TableCell>
                    <TableCell>
                      <PropertyStatusBadge status={row.status} />
                      {row.status === 'PENDING_ACTIVATION' && row.key ? (
                        <span className="mt-0.5 block text-label text-ink-secondary">{row.key.expired ? 'Key expired' : `Key …${row.key.last4}`}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="secondary" onClick={() => setOpen(row.id)} icon={<Lucide.Eye size={16} />}>
                        {row.status === 'PENDING_REVIEW' ? 'Review' : 'View'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
      )}

      {open ? <ReviewDrawer propertyId={open} onClose={() => setOpen(null)} onChanged={queue.refresh} /> : null}
      </Card>
    </div>
  );
}
