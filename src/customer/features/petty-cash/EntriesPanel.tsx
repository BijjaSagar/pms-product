import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { PromptDialog } from '../../../shared/components/ui/overlays';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { pettyCashApi } from '../../../shared/services/pettyCashApi';
import type { BookEntry, EntryKind } from '../../../shared/services/pettyCashApi';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import { shiftDate } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';
import { KIND, counterparty, day, money } from './pettyCashFormat';

const COUNTERPARTY_HEADING: Record<EntryKind, string> = { CASH_IN: 'RECEIVED FROM', CASH_OUT: 'HANDED OVER TO', EXPENSE: 'CATEGORY' };

/**
 * The entries of one kind, or the whole cash book when `kind` is left out: in and out columns with the cash in hand
 * after each line. A voided entry stays, struck through, with its reason.
 */
export function EntriesPanel({
  propertyId,
  currency,
  today,
  kind,
  revision,
  canVoid,
  action,
  onChanged,
}: {
  propertyId: string;
  currency: string;
  today: string;
  kind?: EntryKind;
  /** Bumped by the page after a new entry, to load the list again. */
  revision: number;
  canVoid: boolean;
  action?: ReactNode;
  onChanged: () => void;
}) {
  const [from, setFrom] = useState(shiftDate(today, -29));
  const [to, setTo] = useState(today);
  const [voiding, setVoiding] = useState<BookEntry | null>(null);
  const book = useApiResource(() => pettyCashApi.entries(propertyId, { kind, from, to }), [propertyId, kind, from, to, revision]);
  const data = book.data;
  const isBook = kind === undefined;
  const rows = data?.entries ?? [];
  const total = rows.filter((e) => !e.voided).reduce((sum, e) => sum + Number(e.amount), 0);

  const voidEntry = async (entry: BookEntry, reason: string) => {
    try {
      await pettyCashApi.void(propertyId, entry.id, reason);
      toast(`${entry.code} voided`, { detail: 'It stays on the book, struck through.', tone: 'success' });
      book.refresh();
      onChanged();
    } catch (cause) {
      toast('Could not void it', { detail: displayError(cause), tone: 'danger' });
    }
  };

  return (
    <Card>
      <CardTitle
        title={isBook ? 'Cash book' : KIND[kind].label}
        subtitle={isBook ? 'Every entry in date order, with the cash in hand after each.' : undefined}
        icon={isBook ? Lucide.BookOpen : kind === 'CASH_IN' ? Lucide.ArrowDownToLine : kind === 'CASH_OUT' ? Lucide.ArrowUpFromLine : Lucide.ReceiptText}
        action={action}
      />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Field label="From"><TextField type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><TextField type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
        {data ? (
          <p className="tnum ml-auto text-label text-ink-secondary">
            {isBook
              ? <>Opening {money(data.openingBalance, currency)} · Closing <span className="font-semibold text-ink">{money(data.closingBalance, currency)}</span></>
              : <>Total <span className="font-semibold text-ink">{money(total, currency)}</span></>}
          </p>
        ) : null}
      </div>

      <div className={`mt-3 ${book.loading && data ? 'opacity-60' : ''}`} aria-busy={book.loading}>
        {book.error && !data ? (
          <p role="alert" className="py-6 text-center text-label text-danger-text">Could not load the entries: {book.error}</p>
        ) : !data ? (
          <CardSkeleton lines={4} label="Loading entries" />
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-label text-ink-secondary">No entries between these dates.</p>
        ) : (
          <TableContainer>
            <table className="pms-table w-full text-left">
              <thead>
                <tr>
                  <th>NO.</th>
                  <th>DATE</th>
                  <th>{isBook ? 'FROM / TO' : COUNTERPARTY_HEADING[kind]}</th>
                  <th>DESCRIPTION</th>
                  <th>BY</th>
                  {isBook ? (
                    <>
                      <th className="text-right">IN</th>
                      <th className="text-right">OUT</th>
                      <th className="text-right">BALANCE</th>
                    </>
                  ) : <th className="text-right">AMOUNT</th>}
                  {canVoid ? <th className="text-right"><span className="sr-only">Action</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => {
                  const struck = e.voided ? 'line-through text-ink-muted' : '';
                  return (
                    <tr key={e.id}>
                      <td>
                        <span className={`tnum block text-label font-semibold ${e.voided ? 'text-ink-muted' : 'text-ink'}`}>{e.code}</span>
                        {e.voided ? (
                          <span title={`${e.voided.reason ?? ''} · ${e.voided.by ?? ''}`}>
                            <Badge tone="neutral" size="sm">Voided</Badge>
                          </span>
                        ) : null}
                      </td>
                      <td className={`text-label text-ink-secondary ${struck}`}>{day(e.date)}</td>
                      <td className={`text-label text-ink ${struck}`}>{counterparty(e)}</td>
                      <td className={`max-w-[280px] text-label text-ink-secondary ${struck}`}>
                        <span className="block truncate">{e.description}</span>
                        {e.voided?.reason ? <span className="block truncate text-micro text-ink-muted no-underline">Voided: {e.voided.reason}</span> : null}
                      </td>
                      <td className="text-label text-ink-secondary">{e.createdBy}</td>
                      {isBook ? (
                        <>
                          <td className={`tnum text-right text-label text-success-text ${struck}`}>{e.kind === 'CASH_IN' ? money(e.amount, currency) : ''}</td>
                          <td className={`tnum text-right text-label text-danger-text ${struck}`}>{e.kind !== 'CASH_IN' ? money(e.amount, currency) : ''}</td>
                          <td className="tnum text-right text-label font-semibold text-ink">{money(e.balanceAfter, currency)}</td>
                        </>
                      ) : (
                        <td className={`tnum text-right text-label font-semibold text-ink ${struck}`}>{money(e.amount, currency)}</td>
                      )}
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
        subtitle="The entry stays on the book, struck through, and stops counting. This cannot be undone."
        label="Reason"
        confirmLabel="Void entry"
        danger
      />
    </Card>
  );
}
