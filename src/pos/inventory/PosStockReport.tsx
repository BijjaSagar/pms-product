import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Card, CardTitle, TableContainer } from '../../shared/components/ui/display';
import { OpsError } from '../../shared/components/ui/ops';
import { Button, SelectField, TextField } from '../../shared/components/ui/primitives';
import { SummaryStrip } from '../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { posStockApi, type StockMoveKind } from '../../shared/services/posStockApi';
import { formatCurrency } from '../../shared/utils/currency';
import { shiftDate, todayIso } from '../../shared/utils/date';
import { download } from '../posCsv';
import { usePos } from '../posContext';
import { Empty } from '../PosPage';
import { qtyText } from '../stockUnits';
import { useServer } from '../useServer';
import { dayAndTime, signed } from './stockText';

const TABLE = 'pms-table w-full [&_th]:px-3 [&_th]:py-2.5 [&_td]:px-3 [&_td]:py-2.5 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap';
const KINDS: Record<StockMoveKind, string> = {
  RECEIVED: 'Received', USED: 'Used in dishes', WASTED: 'Wasted', TRANSFER_IN: 'Came from an outlet', TRANSFER_OUT: 'Went to an outlet', COUNTED: 'Counted',
};
const HEAD = ['Item', 'Opening', 'Received', 'Used in dishes', 'Wasted', 'Between outlets', 'Count difference', 'Value used'];
const money = (value: string) => formatCurrency(Number(value));

/** What each item did in the dates chosen, and every single change behind it. */
export function PosStockReportTab({ propertyId, outletId }: { propertyId: string; outletId: string }) {
  const { can } = useAuth();
  const { outlets } = usePos();
  const [from, setFrom] = useState(() => shiftDate(todayIso(), -6));
  const [to, setTo] = useState(todayIso);
  const [kind, setKind] = useState<StockMoveKind | ''>('');
  const [page, setPage] = useState(0);
  const range = { from: from || to, to: to || from, outletId };
  const asked = JSON.stringify([propertyId, range]);
  const summary = useServer(`summary:${asked}`, () => posStockApi.summary(propertyId, range));
  const moves = useServer(`moves:${asked}:${kind}:${page}`, () => posStockApi.movements(propertyId, { ...range, kind: kind || undefined, page }));
  const problem = summary.problem ?? moves.problem;
  const rows = summary.data?.rows.map((row) => [
    row.name, qtyText(row.opening, row.unit), qtyText(row.received, row.unit), qtyText(row.used, row.unit), qtyText(row.wasted, row.unit),
    row.moved ? signed(row.moved, row.unit) : '–', row.difference ? signed(row.difference, row.unit) : '–', money(row.usedValue),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From">
          <TextField type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(0); }} />
        </Field>
        <Field label="To">
          <TextField type="date" value={to} min={from} max={todayIso()} onChange={(e) => { setTo(e.target.value); setPage(0); }} />
        </Field>
        {can('report.export') && (
          <Button
            className="ml-auto"
            disabled={!rows?.length}
            icon={<Lucide.Download size={14} />}
            onClick={() => rows && download([{ title: `Stock of ${outlets.find((outlet) => outlet.id === outletId)?.name ?? ''}, ${range.from} to ${range.to}`, head: HEAD, rows }], `pos-stock-${range.from}-to-${range.to}.csv`)}
          >
            Export CSV
          </Button>
        )}
      </div>
      {problem && (
        <OpsError
          message={problem}
          onRetry={() => {
            summary.reload();
            moves.reload();
          }}
        />
      )}
      {summary.data && (
        <SummaryStrip
          label="Totals"
          columns="md:grid-cols-4"
          items={[
            { label: 'Received', value: money(summary.data.totals.received), hint: 'From suppliers', icon: Lucide.PackagePlus, tone: 'primary' },
            { label: 'Used in dishes', value: money(summary.data.totals.used), hint: 'Food cost of what was made', icon: Lucide.ChefHat, tone: 'success' },
            { label: 'Wasted', value: money(summary.data.totals.wasted), hint: 'Thrown away', icon: Lucide.Trash, tone: 'warning' },
            { label: 'Count difference', value: money(summary.data.totals.difference), hint: 'Below zero is missing', icon: Lucide.Scale, tone: 'danger' },
          ]}
        />
      )}
      <Card>
        <CardTitle title="By item" icon={Lucide.Package} />
        {!rows ? (
          !problem && <p className="text-label text-ink-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <Empty icon={Lucide.Package} title="Nothing here" hint="No stock came or went in these dates." />
        ) : (
          <TableContainer>
            <table className={TABLE}>
              <thead>
                <tr>
                  {HEAD.map((head) => (
                    <th key={head} className="text-label font-semibold">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, at) => (
                      <td key={at} className={at ? 'tnum text-ink-secondary' : 'font-semibold text-ink'}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        )}
      </Card>
      <Card>
        <CardTitle
          title="Every change"
          icon={Lucide.History}
          action={
            <SelectField aria-label="Kind of change" value={kind} onChange={(e) => { setKind(e.target.value as StockMoveKind | ''); setPage(0); }}>
              <option value="">All changes</option>
              {Object.entries(KINDS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </SelectField>
          }
        />
        {!moves.data ? (
          !problem && <p className="text-label text-ink-muted">Loading…</p>
        ) : moves.data.rows.length === 0 ? (
          <Empty icon={Lucide.History} title="Nothing here" hint="No such change in these dates." />
        ) : (
          <TableContainer>
            <table className={TABLE}>
              <thead>
                <tr>
                  {['When', 'Item', 'What', 'Change', 'Left', 'Value', 'For', 'By'].map((head) => (
                    <th key={head} className="text-label font-semibold">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {moves.data.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="tnum">{dayAndTime(row.at)}</td>
                    <td className="font-semibold text-ink">{row.item}</td>
                    <td>{KINDS[row.kind]}</td>
                    <td className="tnum text-ink">{signed(row.qty, row.unit)}</td>
                    <td className="tnum">{qtyText(row.balance, row.unit)}</td>
                    <td className="tnum">{money(row.value)}</td>
                    <td>{row.note}</td>
                    <td>{row.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableContainer>
        )}
        {(page > 0 || moves.data?.more) && (
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button disabled={page === 0} onClick={() => setPage(page - 1)}>
              Newer
            </Button>
            <Button disabled={!moves.data?.more} onClick={() => setPage(page + 1)}>
              Older
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}
