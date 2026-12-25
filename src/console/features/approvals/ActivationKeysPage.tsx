import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { ActivationKeyDialog } from '../../../shared/components/ui/ActivationKeyDialog';
import { Tabs } from '../../../shared/components/ui/controls';
import { Badge, Card, TableContainer } from '../../../shared/components/ui/display';
import { ConfirmDialog } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { approvalApi } from '../../../shared/services/approvalApi';
import type { ActivationKeyRow, KeyStatus } from '../../../shared/services/approvalApi';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import type { BadgeTone } from '../../../shared/utils/status';
import { toast } from '../../../shared/utils/toast';
import { OpsEmpty } from '../../../shared/components/ui/ops';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { showDate } from '../../../shared/utils/date';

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
    <div className="pms-page">
      <PageHeader
        title="Activation keys"
        subtitle="Each approved property has one key. It works once, and only the last four characters are kept"
        action={
          <Button variant="secondary" onClick={keys.refresh} icon={<Lucide.RefreshCw size={16} />}>
            Refresh
          </Button>
        }
      />
      <Tabs label="Key status" active={filter} onChange={setFilter} tabs={TABS} />
      <Card>
      {!rows && keys.loading ? (
        <CardSkeleton lines={5} label="Loading keys" />
      ) : keys.error && !rows ? (
        <p role="alert" className="py-2 text-center text-label text-danger-text">
          Could not load the keys: {keys.error}
        </p>
      ) : visible.length === 0 ? (
        <OpsEmpty icon={Lucide.KeyRound} title="No keys here" hint="A key is issued when you approve a property on Approvals" />
      ) : (
        <TableContainer busy={keys.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Property</TableHeaderCell>
                  <TableHeaderCell>Owner</TableHeaderCell>
                  <TableHeaderCell>Key</TableHeaderCell>
                  <TableHeaderCell>Issued</TableHeaderCell>
                  <TableHeaderCell>Expires</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((row) => {
                  const status = STATUS[row.status];
                  const waiting = row.status === 'ISSUED' || row.status === 'EXPIRED';
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium text-ink">{row.propertyName}</TableCell>
                      <TableCell className="text-ink-secondary">{row.ownerName}</TableCell>
                      <TableCell>
                        <code className="font-mono text-label text-ink-secondary">•••• •••• •••• {row.last4}</code>
                      </TableCell>
                      <TableCell className="text-ink-secondary">{showDate(row.issuedAt)}</TableCell>
                      <TableCell className="text-ink-secondary">{row.status === 'USED' ? `Used ${showDate(row.usedAt)}` : row.status === 'REVOKED' ? `Revoked ${showDate(row.revokedAt)}` : showDate(row.expiresAt)}</TableCell>
                      <TableCell>
                        <Badge tone={status.tone} dot>
                          {status.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {waiting ? (
                          <span className="inline-flex items-center justify-end gap-2">
                            <Button variant="secondary" disabled={busy === row.id} onClick={() => void reissue(row)} icon={<Lucide.RefreshCw size={16} />}>
                              Issue new
                            </Button>
                            {row.status === 'ISSUED' ? (
                              <Button variant="secondary" disabled={busy === row.id} onClick={() => setRevoking(row)} icon={<Lucide.Ban size={16} />}>
                                Revoke
                              </Button>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-label text-ink-secondary">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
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
    </div>
  );
}
