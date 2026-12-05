import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { Modal, PromptDialog } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { CashRequest, FundView, Replenishment } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import { shiftDate } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { LEDGER_TYPE, REQUEST_STATUS, day, money, parseAmount } from './pettyCashFormat';

/** The loading, failed and empty states every tab shares; the table when there is something to show. */
function Loaded<T>({ resource, empty, label, children }: {
  resource: { data: T[] | null; error: string | null };
  empty: string;
  label: string;
  children: (rows: T[]) => ReactNode;
}) {
  if (resource.error && !resource.data) return <p role="alert" className="py-6 text-center text-label text-danger-text">Could not load {label}: {resource.error}</p>;
  if (!resource.data) return <CardSkeleton lines={4} label={`Loading ${label}`} />;
  if (resource.data.length === 0) return <p className="py-10 text-center text-label text-ink-secondary">{empty}</p>;
  return <>{children(resource.data)}</>;
}

export function RequestsTable({ rows, currency, onOpen, empty }: { rows: CashRequest[]; currency: string; onOpen: (row: CashRequest) => void; empty: string }) {
  if (rows.length === 0) return <p className="py-10 text-center text-label text-ink-secondary">{empty}</p>;
  return (
    <TableContainer>
      <table className="pms-table w-full text-left">
        <thead>
          <tr>
            <th>REQUEST</th>
            <th>FOR</th>
            <th>ASKED BY</th>
            <th>STATUS</th>
            <th className="text-right">AMOUNT</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="cursor-pointer" onClick={() => onOpen(r)}>
              <td>
                <Button variant="link" onClick={(e) => { e.stopPropagation(); onOpen(r); }}>{r.code}</Button>
                <span className="block text-micro text-ink-muted">{day(r.createdAt)}</span>
              </td>
              <td className="max-w-[280px] truncate text-label text-ink">{r.purpose}</td>
              <td className="text-label text-ink-secondary">{r.requesterName}</td>
              <td>
                <span className="inline-flex items-center gap-1.5">
                  <Badge tone={REQUEST_STATUS[r.status].tone} size="sm" dot>{REQUEST_STATUS[r.status].label}</Badge>
                  {r.status === 'POSTED' ? <Lucide.Lock size={13} className="text-ink-muted" aria-label="Read-only" /> : null}
                </span>
              </td>
              <td className="tnum text-right text-label font-semibold text-ink">{money(r.amount, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableContainer>
  );
}

/** Settled vouchers waiting for Accounts, ticked and posted together; and the ones already posted. */
export function VouchersPanel({ propertyId, currency, canPost, onOpenRequest, onPosted }: {
  propertyId: string;
  currency: string;
  canPost: boolean;
  onOpenRequest: (requestId: string) => void;
  onPosted: () => void;
}) {
  const [show, setShow] = useState<'SETTLED' | 'POSTED'>('SETTLED');
  const vouchers = useApiResource(() => pettyCashApi.vouchers(propertyId, show), [propertyId, show]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const rows = vouchers.data ?? [];
  const selectable = canPost && show === 'SETTLED';

  const post = async () => {
    setBusy(true);
    try {
      await pettyCashApi.post(propertyId, [...ticked]);
      toast(`${ticked.size} ${ticked.size === 1 ? 'voucher' : 'vouchers'} posted`, { detail: 'They are locked now; a correction needs a new voucher.', tone: 'success' });
      setTicked(new Set());
      vouchers.refresh();
      onPosted();
    } catch (cause) {
      toast('Nothing was posted', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: string) => setTicked((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const total = rows.filter((v) => ticked.has(v.id)).reduce((sum, v) => sum + Number(v.billAmount), 0);

  return (
    <Card>
      <CardTitle
        title={show === 'SETTLED' ? 'Settled, to post' : 'Posted'}
        subtitle={show === 'SETTLED' ? 'Check each bill, then post. Posted vouchers cannot be changed.' : 'Locked. Corrections were made with a new voucher.'}
        icon={Lucide.ReceiptText}
        action={
          <SelectField value={show} aria-label="Which vouchers" onChange={(e) => { setShow(e.target.value as 'SETTLED' | 'POSTED'); setTicked(new Set()); }}>
            <option value="SETTLED">To post</option>
            <option value="POSTED">Posted</option>
          </SelectField>
        }
      />
      <div className="mt-3">
        <Loaded resource={vouchers} label="the vouchers" empty={show === 'SETTLED' ? 'Nothing waits to be posted.' : 'No posted vouchers yet.'}>
          {(list) => (
            <TableContainer>
              <table className="pms-table w-full text-left">
                <thead>
                  <tr>
                    {selectable ? (
                      <th className="w-8">
                        <Checkbox
                          aria-label="Tick all"
                          checked={ticked.size === list.length}
                          onChange={(e) => setTicked(e.target.checked ? new Set(list.map((v) => v.id)) : new Set())}
                        />
                      </th>
                    ) : null}
                    <th>VOUCHER</th>
                    <th>REQUEST</th>
                    <th>CATEGORY</th>
                    <th>BILL DATE</th>
                    <th className="text-right">BILL</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((v) => (
                    <tr key={v.id}>
                      {selectable ? (
                        <td><Checkbox aria-label={`Tick ${v.code}`} checked={ticked.has(v.id)} onChange={() => toggle(v.id)} /></td>
                      ) : null}
                      <td>
                        <span className="inline-flex items-center gap-1 text-label font-semibold text-ink">
                          {v.postedAt ? <Lucide.Lock size={12} className="text-ink-muted" aria-hidden="true" /> : null}
                          {v.code}
                        </span>
                        {v.correctsVoucherId ? <span className="block text-micro text-ink-muted">Correction</span> : null}
                      </td>
                      <td>
                        <Button variant="link" onClick={() => onOpenRequest(v.requestId)}>{v.requestCode}</Button>
                        <span className="block max-w-[240px] truncate text-micro text-ink-secondary">{v.purpose} · {v.requesterName}</span>
                      </td>
                      <td className="text-label text-ink-secondary">{v.expenseCategory}</td>
                      <td className="text-label text-ink-secondary">{day(v.billDate)}</td>
                      <td className="tnum text-right text-label font-semibold text-ink">{money(v.billAmount, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}
        </Loaded>
      </div>
      {selectable && ticked.size > 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          <span className="tnum text-label text-ink-secondary">{ticked.size} ticked · {money(total.toFixed(2), currency)}</span>
          <Button variant="primary" disabled={busy} onClick={() => void post()} icon={<Lucide.Stamp size={14} />}>{busy ? 'Posting…' : 'Post vouchers'}</Button>
        </div>
      ) : null}
    </Card>
  );
}

export function LedgerPanel({ propertyId, currency, today }: { propertyId: string; currency: string; today: string }) {
  const [from, setFrom] = useState(shiftDate(today, -29));
  const [to, setTo] = useState(today);
  const ledger = useApiResource(() => pettyCashApi.ledger(propertyId, { from, to }), [propertyId, from, to]);
  const data = ledger.data;

  return (
    <Card>
      <CardTitle title="Cash book" subtitle="Every rupee in and out. Entries are never changed: mistakes are fixed by a new entry." icon={Lucide.BookOpen} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="From"><TextField type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><TextField type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
        {data ? (
          <p className="tnum ml-auto text-label text-ink-secondary">
            Opening {money(data.openingBalance, currency)} · Closing <span className="font-semibold text-ink">{money(data.closingBalance, currency)}</span>
          </p>
        ) : null}
      </div>
      <div className="mt-3">
        <Loaded resource={{ data: data?.entries ?? null, error: ledger.error }} label="the cash book" empty="No entries in these dates.">
          {(entries) => (
            <TableContainer>
              <table className="pms-table w-full text-left">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>DATE</th>
                    <th>ENTRY</th>
                    <th>BY</th>
                    <th className="text-right">IN</th>
                    <th className="text-right">OUT</th>
                    <th className="text-right">BALANCE</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="tnum text-label text-ink-muted">{e.number}</td>
                      <td className="text-label text-ink-secondary">{day(e.date)}</td>
                      <td>
                        <span className="block text-label font-semibold text-ink">{LEDGER_TYPE[e.type]}</span>
                        <span className="block max-w-[320px] truncate text-micro text-ink-secondary">{e.narration}</span>
                      </td>
                      <td className="text-label text-ink-secondary">{e.createdBy}</td>
                      <td className="tnum text-right text-label text-success-text">{e.direction === 'IN' ? money(e.amount, currency) : ''}</td>
                      <td className="tnum text-right text-label text-danger-text">{e.direction === 'OUT' ? money(e.amount, currency) : ''}</td>
                      <td className="tnum text-right text-label font-semibold text-ink">{money(e.balanceAfter, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}
        </Loaded>
      </div>
    </Card>
  );
}

export function CountsPanel({ propertyId, currency, revision, action }: { propertyId: string; currency: string; revision: number; action: ReactNode }) {
  const counts = useApiResource(() => pettyCashApi.counts(propertyId), [propertyId, revision]);
  return (
    <Card>
      <CardTitle title="Daily counts" subtitle="Count the box once a day. A difference is booked so the book matches the cash." icon={Lucide.Calculator} action={action} />
      <div className="mt-3">
        <Loaded resource={counts} label="the counts" empty="The cash has not been counted yet.">
          {(rows) => (
            <TableContainer>
              <table className="pms-table w-full text-left">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>COUNTED BY</th>
                    <th className="text-right">BOOK</th>
                    <th className="text-right">COUNTED</th>
                    <th className="text-right">DIFFERENCE</th>
                    <th>NOTE</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td className="text-label text-ink">{day(c.date)}</td>
                      <td className="text-label text-ink-secondary">{c.countedBy}</td>
                      <td className="tnum text-right text-label text-ink-secondary">{money(c.book, currency)}</td>
                      <td className="tnum text-right text-label text-ink">{money(c.counted, currency)}</td>
                      <td className={`tnum text-right text-label font-semibold ${Number(c.variance) === 0 ? 'text-success-text' : 'text-danger-text'}`}>
                        {Number(c.variance) === 0 ? 'Matches' : money(c.variance, currency)}
                      </td>
                      <td className="max-w-[260px] truncate text-label text-ink-secondary">{c.note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}
        </Loaded>
      </div>
    </Card>
  );
}

const TOP_UP_STATUS: Record<Replenishment['status'], { label: string; tone: 'warning' | 'success' | 'danger' }> = {
  REQUESTED: { label: 'Waiting for Accounts', tone: 'warning' },
  RELEASED: { label: 'Released', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

/** Release form for Accounts: how much, from where, and the cheque or transfer number. */
function ReleaseDialog({ row, onClose, onDone, propertyId, currency }: { row: Replenishment; onClose: () => void; onDone: () => void; propertyId: string; currency: string }) {
  const [value, setValue] = useState(row.requestedAmount);
  const [source, setSource] = useState<'CASH' | 'BANK'>('CASH');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const amount = parseAmount(value);
    if (!amount) return setError('Enter the amount released.');
    setBusy(true);
    setError(null);
    try {
      await pettyCashApi.release(propertyId, row.id, { amount, source, reference: reference.trim() || undefined });
      toast('Top-up released', { detail: `${money(amount.toFixed(2), currency)} added to the box.`, tone: 'success' });
      onDone();
    } catch (cause) {
      setError(displayError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Release top-up ${row.number}`}
      subtitle={`Asked for ${money(row.requestedAmount, currency)} by ${row.requestedBy}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>{busy ? 'Releasing…' : 'Release'}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={`Amount (${currency})`} required>
          <TextField inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="tnum" />
        </Field>
        <Field label="From">
          <SelectField value={source} onChange={(e) => setSource(e.target.value as 'CASH' | 'BANK')}>
            <option value="CASH">Main cash</option>
            <option value="BANK">Bank</option>
          </SelectField>
        </Field>
        <Field label="Reference">
          <TextField value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} placeholder="Cheque or transfer no." />
        </Field>
      </div>
      {error ? <p role="alert" className="mt-3 text-label font-medium text-danger-text">{error}</p> : null}
    </Modal>
  );
}

/** The Property Admin asks for the box to be brought back to the float; Accounts releases or refuses. */
export function ReplenishmentsPanel({ propertyId, fund, canManage, canPost, onChanged }: {
  propertyId: string;
  fund: FundView;
  canManage: boolean;
  canPost: boolean;
  onChanged: () => void;
}) {
  const list = useApiResource(() => pettyCashApi.replenishments(propertyId), [propertyId]);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [releasing, setReleasing] = useState<Replenishment | null>(null);
  const [rejecting, setRejecting] = useState<Replenishment | null>(null);
  const gap = Math.max(0, Number(fund.floatAmount) - Number(fund.balance));
  const waiting = (list.data ?? []).some((r) => r.status === 'REQUESTED');

  const done = (label: string) => {
    toast(label, { tone: 'success' });
    list.refresh();
    onChanged();
  };

  const ask = async () => {
    setBusy(true);
    try {
      await pettyCashApi.askTopUp(propertyId, { note: note.trim() || undefined });
      setAsking(false);
      setNote('');
      done('Top-up asked for');
    } catch (cause) {
      toast('Could not ask for a top-up', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle
        title="Top-ups"
        subtitle={`Brings the box back to the float of ${money(fund.floatAmount, fund.currency)}.`}
        icon={Lucide.ArrowDownToLine}
        action={canManage && fund.status === 'OPEN' ? (
          <Button variant="primary" disabled={waiting || gap === 0} onClick={() => setAsking(true)} title={waiting ? 'One top-up is already waiting.' : gap === 0 ? 'The box is full.' : undefined} icon={<Lucide.Plus size={14} />}>
            Ask for {money(gap.toFixed(2), fund.currency)}
          </Button>
        ) : null}
      />
      <div className="mt-3">
        <Loaded resource={list} label="the top-ups" empty="No top-ups yet.">
          {(rows) => (
            <TableContainer>
              <table className="pms-table w-full text-left">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>ASKED</th>
                    <th>STATUS</th>
                    <th className="text-right">ASKED FOR</th>
                    <th className="text-right">RELEASED</th>
                    {canPost ? <th className="text-right">ACTION</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="tnum text-label text-ink-muted">{r.number}</td>
                      <td>
                        <span className="block text-label text-ink">{r.requestedBy} · {day(r.requestedAt)}</span>
                        {r.note ? <span className="block max-w-[260px] truncate text-micro text-ink-secondary">{r.note}</span> : null}
                      </td>
                      <td>
                        <Badge tone={TOP_UP_STATUS[r.status].tone} size="sm" dot>{TOP_UP_STATUS[r.status].label}</Badge>
                        {r.status === 'RELEASED' ? <span className="block text-micro text-ink-secondary">{r.source === 'BANK' ? 'Bank' : 'Main cash'}{r.reference ? ` · ${r.reference}` : ''} · {r.releasedBy}</span> : null}
                        {r.status === 'REJECTED' ? <span className="block text-micro text-ink-secondary">{r.rejectionReason}</span> : null}
                      </td>
                      <td className="tnum text-right text-label text-ink-secondary">{money(r.requestedAmount, fund.currency)}</td>
                      <td className="tnum text-right text-label font-semibold text-ink">{r.releasedAmount ? money(r.releasedAmount, fund.currency) : '—'}</td>
                      {canPost ? (
                        <td className="text-right">
                          {r.status === 'REQUESTED' ? (
                            <span className="inline-flex gap-1.5">
                              <Button variant="danger" onClick={() => setRejecting(r)}>Reject</Button>
                              <Button variant="primary" onClick={() => setReleasing(r)}>Release</Button>
                            </span>
                          ) : <span className="text-label text-ink-muted">—</span>}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableContainer>
          )}
        </Loaded>
      </div>

      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title="Ask for a top-up"
        subtitle={`Accounts will be asked for ${money(gap.toFixed(2), fund.currency)}: the float less the ${money(fund.balance, fund.currency)} in the box.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void ask()} disabled={busy}>{busy ? 'Sending…' : 'Ask Accounts'}</Button>
          </>
        }
      >
        <Field label="Note">
          <TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
      {releasing ? (
        <ReleaseDialog row={releasing} propertyId={propertyId} currency={fund.currency} onClose={() => setReleasing(null)} onDone={() => { setReleasing(null); list.refresh(); onChanged(); }} />
      ) : null}
      <PromptDialog
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          const row = rejecting;
          if (!row || !reason.trim()) return toast('Give a reason', { tone: 'warning' });
          setRejecting(null);
          try {
            await pettyCashApi.rejectTopUp(propertyId, row.id, reason.trim());
            done('Top-up rejected');
          } catch (cause) {
            toast('Could not reject it', { detail: displayError(cause), tone: 'danger' });
          }
        }}
        title="Reject this top-up?"
        label="Reason"
        confirmLabel="Reject"
        danger
      />
    </Card>
  );
}
