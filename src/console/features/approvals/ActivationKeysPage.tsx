import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ActivationKeyDialog } from '../../../shared/components/ui/ActivationKeyDialog';
import { Tabs } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { ConfirmDialog } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { approvalApi } from '../../../shared/services/approvalApi';
import type { ActivationKeyRow, KeyStatus } from '../../../shared/services/approvalApi';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import type { BadgeTone } from '../../../shared/utils/status';
import { toast } from '../../../shared/utils/toast';

type Filter = KeyStatus | 'ALL';

const STATUS: Record<KeyStatus, { label: string; tone: BadgeTone }> = {
  ISSUED: { label: 'Waiting to be used', tone: 'info' },
  USED: { label: 'Used', tone: 'success' },
  EXPIRED: { label: 'Expired', tone: 'warning' },
  REVOKED: { label: 'Revoked', tone: 'neutral' },
};

const TABS: Array<{ id: Filter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'ISSUED', label: 'Waiting' },
  { id: 'USED', label: 'Used' },
  { id: 'EXPIRED', label: 'Expired' },
  { id: 'REVOKED', label: 'Revoked' },
];

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** SUPER_ADMIN only: every activation key with its status. A key is never shown again after it is issued. */
export function ActivationKeysPage() {
  const keys = useApiResource(() => approvalApi.keys(), []);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [busy, setBusy] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ActivationKeyRow | null>(null);
  const [shown, setShown] = useState<{ propertyName: string; ownerName: string; key: string; expiresAt: string } | null>(null);
  const rows = keys.data;
  const visible = rows ? rows.filter((row) => filter === 'ALL' || row.status === filter) : [];

  const reissue = async (row: ActivationKeyRow) => {
    setBusy(row.id);
    try {
      const issued = await approvalApi.reissue(row.propertyId);
      setShown({ propertyName: row.propertyName, ownerName: row.ownerName, key: issued.key, expiresAt: issued.expiresAt });
      keys.refresh();
    } catch (cause) {
      toast('Could not issue a new key', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  const revoke = async (row: ActivationKeyRow) => {
    setBusy(row.id);
    try {
      await approvalApi.revokeKey(row.id);
      toast('Key revoked', { detail: `${row.propertyName} cannot be activated until you issue a new key.`, tone: 'success' });
      keys.refresh();
    } catch (cause) {
      toast('Could not revoke the key', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardTitle
        title="Activation keys"
        subtitle="Each approved property has one key. It works once, and only the last four characters are kept."
        icon={Lucide.KeyRound}
        action={
          <Button variant="secondary" onClick={keys.refresh} icon={<Lucide.RefreshCw size={16} />}>
            Refresh
          </Button>
        }
      />
      <div className="mt-3">
        <Tabs label="Key status" active={filter} onChange={setFilter} tabs={TABS} />
      </div>

      {!rows && keys.loading ? (
        <CardSkeleton lines={5} label="Loading keys" />
      ) : keys.error && !rows ? (
        <p role="alert" className="py-6 text-center text-label text-danger-text">
          Could not load the keys: {keys.error}
        </p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center">
          <Lucide.KeyRound size={28} className="text-ink-secondary" aria-hidden="true" />
          <p className="text-body font-medium text-ink">No keys here</p>
          <p className="text-label text-ink-secondary">A key is issued when you approve a property on Approvals.</p>
        </div>
      ) : (
        <div className={`mt-3 ${keys.loading ? 'opacity-60' : ''}`} aria-busy={keys.loading}>
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Owner</th>
                  <th>Key</th>
                  <th>Issued</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const status = STATUS[row.status];
                  const waiting = row.status === 'ISSUED' || row.status === 'EXPIRED';
                  return (
                    <tr key={row.id}>
                      <td className="text-label font-medium text-ink">{row.propertyName}</td>
                      <td className="text-label text-ink-secondary">{row.ownerName}</td>
                      <td>
                        <code className="font-mono text-label text-ink-secondary">•••• •••• •••• {row.last4}</code>
                      </td>
                      <td className="text-label text-ink-secondary">{day(row.issuedAt)}</td>
                      <td className="text-label text-ink-secondary">{row.status === 'USED' ? `Used ${day(row.usedAt)}` : row.status === 'REVOKED' ? `Revoked ${day(row.revokedAt)}` : day(row.expiresAt)}</td>
                      <td>
                        <Badge tone={status.tone} size="sm" dot>
                          {status.label}
                        </Badge>
                      </td>
                      <td className="text-right">
                        {waiting ? (
                          <span className="inline-flex items-center justify-end gap-2">
                            <Button variant="secondary" disabled={busy === row.id} onClick={() => void reissue(row)} icon={<Lucide.RefreshCw size={16} />}>
                              Issue new
                            </Button>
                            {row.status === 'ISSUED' ? (
                              <Button variant="danger" disabled={busy === row.id} onClick={() => setRevoking(row)} icon={<Lucide.Ban size={16} />}>
                                Revoke
                              </Button>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-label text-ink-secondary">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        </div>
      )}

      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={() => (revoking ? revoke(revoking) : undefined)}
        title="Revoke this key?"
        body={revoking ? `The key ending ${revoking.last4} for ${revoking.propertyName} will stop working.` : ''}
        note="The property stays approved. Issue a new key when the owner is ready to activate it."
        confirmLabel="Revoke key"
        danger
      />
      <ActivationKeyDialog issued={shown} onClose={() => setShown(null)} />
    </Card>
  );
}
