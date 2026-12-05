import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { PromptDialog } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { OwnerWaiting } from '../../../shared/services/pettyCashApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';

/** T15: petty cash requests above a voucher limit, across the owner's properties. Only the owner decides them (R10). */
export function PettyCashWaitingCard({ ownerId }: { ownerId: string }) {
  const waiting = useApiResource(() => pettyCashApi.waitingForOwner(ownerId), [ownerId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<OwnerWaiting | null>(null);
  const rows = waiting.data ?? [];
  // Nothing to decide, or the list could not load: the dashboard stays as it was rather than showing an empty card.
  if (rows.length === 0) return null;

  const decide = async (row: OwnerWaiting, reason?: string) => {
    setBusy(row.id);
    try {
      if (reason === undefined) await pettyCashApi.approve(row.propertyId, row.id);
      else await pettyCashApi.reject(row.propertyId, row.id, reason);
      toast(reason === undefined ? `${row.code} approved` : `${row.code} rejected`, { detail: row.propertyName, tone: 'success' });
      waiting.refresh();
    } catch (cause) {
      toast('That did not work', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardTitle
        title="Needs attention"
        subtitle={`${rows.length} petty cash ${rows.length === 1 ? 'request is' : 'requests are'} above the voucher limit and wait for you.`}
        icon={Lucide.Wallet}
      />
      <div className="mt-3">
        <TableContainer>
          <table className="pms-table w-full text-left">
            <thead>
              <tr>
                <th>REQUEST</th>
                <th>PROPERTY</th>
                <th>ASKED BY</th>
                <th className="text-right">AMOUNT</th>
                <th className="text-right">ACTION</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="block text-label font-semibold text-ink">{row.code}</span>
                    <span className="block max-w-[260px] truncate text-micro text-ink-secondary">{row.purpose}</span>
                  </td>
                  <td className="text-label text-ink-secondary">{row.propertyName}</td>
                  <td className="text-label text-ink-secondary">{row.requesterName}</td>
                  <td className="tnum text-right text-label font-semibold text-ink">{formatCurrency(Number(row.amount), row.currency)}</td>
                  <td className="text-right">
                    <span className="inline-flex gap-1.5">
                      <Button variant="danger" disabled={busy === row.id} onClick={() => setRejecting(row)}>Reject</Button>
                      <Button variant="primary" disabled={busy === row.id} onClick={() => void decide(row)} icon={<Lucide.Check size={13} />}>Approve</Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableContainer>
      </div>
      <PromptDialog
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          const row = rejecting;
          if (!row || !reason.trim()) return toast('Give a reason', { tone: 'warning' });
          setRejecting(null);
          await decide(row, reason.trim());
        }}
        title={rejecting ? `Reject ${rejecting.code}?` : 'Reject?'}
        label="Reason"
        confirmLabel="Reject"
        danger
      />
    </Card>
  );
}
