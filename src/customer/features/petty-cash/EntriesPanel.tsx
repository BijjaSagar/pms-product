import { useState } from 'react';
import type { ReactNode } from 'react';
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
import { KIND, counterparty, day, money } from './pettyCashFormat';
import { showTime } from '../../../shared/utils/date';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { useKept } from '../../../shared/navigation/address';

const TYPE_TONE: Record<EntryKind, 'success' | 'info' | 'warning'> = { CASH_IN: 'success', CASH_OUT: 'info', EXPENSE: 'warning' };

/**
 * Every petty cash entry in one table, newest first: Sr, date and time, voucher ID, type, category and the user who
 * recorded it, then the money together: credit (cash in), debit (cash out and expenses) and the cash in hand after it.
 * The server works out the balance over the whole book, so filtering by type does not change it. A voided entry stays,
 * struck through, with its reason, and leaves the balance as it was.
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
  const [from, setFrom] = useKept('from', shiftDate(today, -29));
  const [to, setTo] = useKept('to', today);
  const [kind, setKind] = useKept<EntryKind | ''>('kind', '');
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
      <CardTitle title="Transactions" action={action} />
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end sm:gap-2 max-sm:[&>:last-child]:col-span-2">
        <Field label="From"><TextField type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><TextField type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Type">
          <SelectField value={kind} onChange={(e) => setKind(e.target.value as EntryKind | '')}>
            <option value="">All</option>
            {(Object.keys(KIND) as EntryKind[]).map((k) => <option key={k} value={k}>{KIND[k].label}</option>)}
          </SelectField>
        </Field>
      </div>

      <div className={`pms-bleed mt-3 ${book.loading && data ? 'opacity-60' : ''}`} aria-busy={book.loading}>
        {book.error && !data ? (
          <p role="alert" className="py-2 text-center text-label text-danger-text">Could not load the transactions: {book.error}</p>
        ) : !data ? (
          <CardSkeleton lines={4} label="Loading transactions" />
        ) : rows.length === 0 ? (
          <EmptyNote>No transactions between these dates</EmptyNote>
        ) : (
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Sr</TableHeaderCell>
                  <TableHeaderCell>Date / time</TableHeaderCell>
                  <TableHeaderCell>Voucher ID</TableHeaderCell>
                  <TableHeaderCell>Transaction type</TableHeaderCell>
                  <TableHeaderCell>Category</TableHeaderCell>
                  <TableHeaderCell>User</TableHeaderCell>
                  <TableHeaderCell className="text-right">Credit</TableHeaderCell>
                  <TableHeaderCell className="text-right">Debit</TableHeaderCell>
                  <TableHeaderCell className="text-right">Balance</TableHeaderCell>
                  {canVoid ? <TableHeaderCell className="text-right"><span className="sr-only">Action</span></TableHeaderCell> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e, index) => {
                  const struck = e.voided ? 'line-through text-ink-secondary' : '';
                  const incoming = e.kind === 'CASH_IN';
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="tnum text-ink-secondary">{index + 1}</TableCell>
                      <TableCell className={`whitespace-nowrap text-label ${struck || 'text-ink'}`}>
                        {day(e.date)} <span className="text-ink-secondary">{showTime(e.createdAt)}</span>
                      </TableCell>
                      <TableCell className={`tnum whitespace-nowrap text-label font-medium ${struck || 'text-ink'}`}>{e.code}</TableCell>
                      <TableCell>
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <Badge tone={e.voided ? 'neutral' : TYPE_TONE[e.kind]}>{KIND[e.kind].label}</Badge>
                          {e.voided ? <Badge tone="neutral">Voided</Badge> : null}
                        </span>
                        {/* No width of its own, so a long reason wraps instead of widening the column. */}
                        {e.voided?.reason ? (
                          <span className="line-clamp-2 w-0 min-w-full whitespace-normal text-label text-ink-secondary" title={e.voided.reason}>Voided by {e.voided.by}: {e.voided.reason}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className={`text-label ${struck || 'text-ink'}`}>{counterparty(e)}</TableCell>
                      <TableCell className="whitespace-nowrap text-ink-secondary">{e.createdBy}</TableCell>
                      <TableCell className={`tnum whitespace-nowrap text-right text-label font-medium ${struck || 'text-success-text'}`}>
                        {incoming ? money(e.amount, currency) : null}
                      </TableCell>
                      <TableCell className={`tnum whitespace-nowrap text-right text-label font-medium ${struck || 'text-danger-text'}`}>
                        {incoming ? null : money(e.amount, currency)}
                      </TableCell>
                      <TableCell className="tnum whitespace-nowrap text-right text-label font-medium text-ink">{money(e.balanceAfter, currency)}</TableCell>
                      {canVoid ? (
                        <TableCell className="text-right">
                          {e.voided ? null : <Button variant="secondary" onClick={() => setVoiding(e)}>Void</Button>}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
        subtitle="The entry stays in the list, struck through, and stops counting. This cannot be undone"
        label="Reason"
        confirmLabel="Void entry"
        danger
      />
    </Card>
  );
}
