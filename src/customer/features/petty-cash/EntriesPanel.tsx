import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { PromptDialog } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { BookEntry, EntryKind } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import { shiftDate } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { KIND, counterparty, day, money, time } from './pettyCashFormat';

const TYPE_TONE: Record<EntryKind, 'success' | 'info' | 'warning'> = { CASH_IN: 'success', CASH_OUT: 'info', EXPENSE: 'warning' };

/**
 * Every petty cash entry in one table, newest first: Sr, date and time, amount, type, category, voucher ID,
 * description and the user who recorded it. A voided entry stays, struck through, with its reason.
 */
export function EntriesPanel({
  propertyId,
  currency,
  today,
  revision,
  canVoid,
  action,
  onChanged,
}: {
  propertyId: string;
  currency: string;
  today: string;
  /** Bumped by the page after a new entry, to load the list again. */
  revision: number;
  canVoid: boolean;
  action?: ReactNode;
  onChanged: () => void;
}) {
  const [from, setFrom] = useState(shiftDate(today, -29));
  const [to, setTo] = useState(today);
  const [kind, setKind] = useState<EntryKind | ''>('');
  const [voiding, setVoiding] = useState<BookEntry | null>(null);
  const book = useApiResource(() => pettyCashApi.entries(propertyId, { kind: kind || undefined, from, to }), [propertyId, kind, from, to, revision]);
  const data = book.data;
  const rows = data?.entries ?? [];

  const voidEntry = async (entry: BookEntry, reason: string) => {
    try {
      await pettyCashApi.void(propertyId, entry.id, reason);
      toast(`${entry.code} voided`, { detail: 'It stays in the list, struck through.', tone: 'success' });
      book.refresh();
      onChanged();
    } catch (cause) {
      toast('Could not void it', { detail: displayError(cause), tone: 'danger' });
    }
  };

  return (
    <Card>
      <CardTitle title="Transactions" icon={Lucide.BookOpen} action={action} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="From"><TextField type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><TextField type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Type">
          <SelectField value={kind} onChange={(e) => setKind(e.target.value as EntryKind | '')}>
            <option value="">All</option>
            {(Object.keys(KIND) as EntryKind[]).map((k) => <option key={k} value={k}>{KIND[k].label}</option>)}
          </SelectField>
        </Field>
      </div>

      <div className={`mt-3 ${book.loading && data ? 'opacity-60' : ''}`} aria-busy={book.loading}>
        {book.error && !data ? (
          <p role="alert" className="py-6 text-center text-label text-danger-text">Could not load the transactions: {book.error}</p>
        ) : !data ? (
          <CardSkeleton lines={4} label="Loading transactions" />
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-label text-ink-secondary">No transactions between these dates.</p>
        ) : (
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>Sr</th>
                  <th>Date / time</th>
                  <th className="text-right">Amount</th>
                  <th>Transaction type</th>
                  <th>Category</th>
                  <th>Voucher ID</th>
                  <th>Description</th>
                  <th>User</th>
                  {canVoid ? <th className="text-right"><span className="sr-only">Action</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((e, index) => {
                  const struck = e.voided ? 'line-through text-ink-secondary' : '';
                  const incoming = e.kind === 'CASH_IN';
                  return (
                    <tr key={e.id}>
                      <td className="tnum text-label text-ink-secondary">{index + 1}</td>
                      <td className={`whitespace-nowrap text-label ${struck || 'text-ink'}`}>
                        <span className="block">{day(e.date)}</span>
                        <span className="block text-micro text-ink-secondary">{time(e.createdAt)}</span>
                      </td>
                      <td className={`tnum whitespace-nowrap text-right text-label font-medium ${struck || (incoming ? 'text-success-text' : 'text-danger-text')}`}>
                        {incoming ? '+' : '−'}{money(e.amount, currency)}
                      </td>
                      <td>
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <Badge tone={e.voided ? 'neutral' : TYPE_TONE[e.kind]} size="sm">{KIND[e.kind].label}</Badge>
                          {e.voided ? <Badge tone="neutral" size="sm">Voided</Badge> : null}
                        </span>
                      </td>
                      <td className={`text-label ${struck || 'text-ink'}`}>{counterparty(e)}</td>
                      <td className={`tnum whitespace-nowrap text-label font-medium ${struck || 'text-ink'}`}>{e.code}</td>
                      <td className="max-w-[280px] text-label text-ink-secondary">
                        <span className={`block truncate ${struck}`} title={e.description}>{e.description}</span>
                        {e.voided?.reason ? <span className="block truncate text-micro text-ink-secondary">Voided by {e.voided.by}: {e.voided.reason}</span> : null}
                      </td>
                      <td className="whitespace-nowrap text-label text-ink-secondary">{e.createdBy}</td>
                      {canVoid ? (
                        <td className="text-right">
                          {e.voided ? null : <Button variant="link" onClick={() => setVoiding(e)}>Void</Button>}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableContainer>
        )}
      </div>

      <PromptDialog
        open={voiding !== null}
        onClose={() => setVoiding(null)}
        onSubmit={async (reason) => {
          const entry = voiding;
          if (!entry) return;
          if (reason.trim().length < 3) return toast('Say why it is voided', { tone: 'warning' });
          setVoiding(null);
          await voidEntry(entry, reason.trim());
        }}
        title={voiding ? `Void ${voiding.code}?` : 'Void?'}
        subtitle="The entry stays in the list, struck through, and stops counting. This cannot be undone."
        label="Reason"
        confirmLabel="Void entry"
        danger
      />
    </Card>
  );
}
