import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Badge } from '../../../shared/components/ui/display';
import { Drawer, PromptDialog } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { Attachment, CashRequest, Category } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { toast } from '../../../shared/utils/toast';
import { REQUEST_STATUS, day, money } from './pettyCashFormat';
import { SettleDialog } from './SettleDialog';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border py-2 last:border-b-0">
      <dt className="text-label text-ink-secondary">{label}</dt>
      <dd className="min-w-0 text-right text-label font-medium text-ink">{children}</dd>
    </div>
  );
}

/** One request: its story so far and the next step the signed-in person may take. */
export function RequestDrawer({
  request,
  onClose,
  onChanged,
  propertyId,
  currency,
  categories,
  canCorrect,
}: {
  request: CashRequest | null;
  onClose: () => void;
  /** Called with the request as the server now has it. */
  onChanged: (next: CashRequest) => void;
  propertyId: string;
  currency: string;
  categories: Category[];
  /** Holds `petty-cash.post`, so may correct a settled voucher. */
  canCorrect: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [settling, setSettling] = useState(false);
  const [correcting, setCorrecting] = useState(false);

  const act = async (label: string, run: () => Promise<CashRequest>) => {
    setBusy(true);
    try {
      const next = await run();
      toast(label, { detail: `${next.code}: ${REQUEST_STATUS[next.status].label.toLowerCase()}.`, tone: 'success' });
      onChanged(next);
    } catch (cause) {
      toast('That did not work', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const openFile = async (file: Attachment) => {
    try {
      const blob = await pettyCashApi.attachment(propertyId, file.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      toast('Could not open the file', { detail: displayError(cause), tone: 'danger' });
    }
  };

  const upload = async (file: File | undefined) => {
    if (!request || !file) return;
    await act('File added', () => pettyCashApi.attach(propertyId, request.id, request.status === 'PAID' || request.status === 'SETTLED' ? 'BILL' : 'REQUEST', file));
  };

  if (!request) return null;
  const r = request;
  const status = REQUEST_STATUS[r.status];
  const waitsForOwner = r.status === 'PENDING_OWNER' && !r.can.decide;
  const voucher = r.voucher;

  const footer = (
    <>
      {r.can.cancel ? (
        <Button variant="secondary" disabled={busy} onClick={() => void act('Request cancelled', () => pettyCashApi.cancel(propertyId, r.id))}>Cancel request</Button>
      ) : null}
      {r.can.decide ? (
        <>
          <Button variant="danger" disabled={busy} onClick={() => setRejecting(true)} icon={<Lucide.X size={14} />}>Reject</Button>
          <Button variant="primary" disabled={busy} onClick={() => void act('Request approved', () => pettyCashApi.approve(propertyId, r.id))} icon={<Lucide.Check size={14} />}>
            Approve
          </Button>
        </>
      ) : null}
      {r.can.pay ? (
        <Button variant="primary" disabled={busy} onClick={() => void act('Cash paid out', () => pettyCashApi.pay(propertyId, r.id))} icon={<Lucide.Banknote size={14} />}>
          Pay {money(r.amount, currency)}
        </Button>
      ) : null}
      {r.can.settle ? (
        <Button variant="primary" disabled={busy} onClick={() => setSettling(true)} icon={<Lucide.ReceiptText size={14} />}>Settle with bill</Button>
      ) : null}
      {canCorrect && r.status === 'SETTLED' && voucher ? (
        <Button variant="secondary" disabled={busy} onClick={() => setCorrecting(true)} icon={<Lucide.PencilLine size={14} />}>Correct voucher</Button>
      ) : null}
    </>
  );

  return (
    <Drawer open onClose={onClose} title={`${r.code} · ${money(r.amount, currency)}`} subtitle={r.purpose} footer={footer}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status.tone} dot>{status.label}</Badge>
          {r.status === 'POSTED' ? <Lucide.Lock size={14} className="text-ink-muted" aria-label="Posted: read-only" /> : null}
        </div>
        {waitsForOwner ? (
          <p className="rounded-control border border-border bg-warning-bg px-3 py-2 text-label text-warning-text">
            Above the voucher limit: only the owner can approve or reject it.
          </p>
        ) : null}
        {r.status === 'PENDING' && !r.can.decide && r.can.cancel ? (
          <p className="pms-helper">You raised this request, so someone else approves it.</p>
        ) : null}

        <dl>
          <Row label="Asked by">{r.requesterName} · {day(r.createdAt)}</Row>
          {r.notes ? <Row label="Notes">{r.notes}</Row> : null}
          {r.approvedBy ? <Row label="Approved by">{r.approvedBy}{r.approverRole === 'OWNER' ? ' (Owner)' : ''} · {day(r.approvedAt)}</Row> : null}
          {r.rejectedBy ? <Row label="Rejected by">{r.rejectedBy} · {r.rejectionReason}</Row> : null}
          {r.cancelledAt ? <Row label="Cancelled">{day(r.cancelledAt)}</Row> : null}
          {r.paidBy ? <Row label="Paid out by">{r.paidBy} · {day(r.paidAt)}</Row> : null}
        </dl>

        {voucher ? (
          <section aria-label="Voucher">
            <h3 className="pms-label mb-1">Voucher {voucher.code}</h3>
            <dl>
              <Row label="Bill"><span className="tnum">{money(voucher.billAmount, currency)}</span></Row>
              <Row label="Change returned"><span className="tnum">{money(voucher.changeReturned, currency)}</span></Row>
              <Row label="Category">{voucher.expenseCategory}</Row>
              {voucher.vendorName ? <Row label="Vendor">{voucher.vendorName}</Row> : null}
              {voucher.billReference ? <Row label="Bill number">{voucher.billReference}</Row> : null}
              <Row label="Bill date">{day(voucher.billDate)}</Row>
              <Row label="Settled by">{voucher.settledBy} · {day(voucher.settledAt)}</Row>
              {voucher.correctionReason ? <Row label="Corrected because">{voucher.correctionReason}</Row> : null}
              {voucher.postedBy ? <Row label="Posted by">{voucher.postedBy} · {day(voucher.postedAt)}</Row> : null}
            </dl>
            {r.voucherHistory.length > 1 ? (
              <p className="pms-helper mt-1">
                Replaces {r.voucherHistory.filter((v) => v.id !== voucher.id).map((v) => `${v.code} (${money(v.billAmount, currency)})`).join(', ')}.
              </p>
            ) : null}
          </section>
        ) : null}

        <section aria-label="Files">
          <h3 className="pms-label mb-1">Files</h3>
          {r.attachments.length === 0 ? <p className="pms-helper">No quote or bill photo yet.</p> : (
            <ul className="flex flex-col gap-1.5">
              {r.attachments.map((file) => (
                <li key={file.id}>
                  <Button variant="link" onClick={() => void openFile(file)} icon={<Lucide.Paperclip size={13} />}>
                    {file.kind === 'BILL' ? 'Bill' : 'Quote'} · {Math.ceil(file.size / 1024)} KB · {file.uploadedBy}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {r.can.attach && r.attachments.length < 5 ? (
            <label className="mt-2 flex flex-col gap-1">
              <span className="pms-helper">Add a photo or PDF (up to 5 MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                capture="environment"
                disabled={busy}
                className="pms-input min-h-[34px] py-1 md:min-h-[32px]"
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          ) : null}
        </section>
      </div>

      <PromptDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        onSubmit={async (reason) => {
          if (!reason.trim()) return toast('Give a reason', { tone: 'warning' });
          setRejecting(false);
          await act('Request rejected', () => pettyCashApi.reject(propertyId, r.id, reason.trim()));
        }}
        title={`Reject ${r.code}?`}
        label="Reason"
        confirmLabel="Reject"
        danger
      />
      {settling ? (
        <SettleDialog
          open
          onClose={() => setSettling(false)}
          paid={r.amount}
          currency={currency}
          categories={categories}
          onSave={async (input) => {
            const next = await pettyCashApi.settle(propertyId, r.id, input);
            setSettling(false);
            toast('Request settled', { detail: `Voucher ${next.voucher?.code ?? ''} written.`, tone: 'success' });
            onChanged(next);
          }}
        />
      ) : null}
      {correcting && voucher ? (
        <SettleDialog
          open
          onClose={() => setCorrecting(false)}
          paid={r.amount}
          currency={currency}
          categories={categories}
          correcting={voucher}
          onSave={async (input) => {
            const next = await pettyCashApi.correct(propertyId, voucher.id, { ...input, reason: input.reason ?? '' });
            setCorrecting(false);
            toast('Voucher corrected', { detail: `${next.voucher?.code ?? ''} replaces ${voucher.code}.`, tone: 'success' });
            onChanged(next);
          }}
        />
      ) : null}
    </Drawer>
  );
}
