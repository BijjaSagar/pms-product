import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle, TableContainer } from '../shared/components/ui/display';
import { Field } from '../shared/components/ui/controls';
import { Button, SelectField, TextField } from '../shared/components/ui/primitives';
import { SummaryStrip } from '../shared/components/ui/SummaryStrip';
import { useAuth } from '../shared/features/auth/AuthContext';
import { posApi, type PosReport, type PosSalesGroup } from '../shared/services/posApi';
import { formatCurrency } from '../shared/utils/currency';
import { showDay, todayIso } from '../shared/utils/date';
import { usePos } from './posContext';
import { clock } from './posData';
import { PosPage } from './PosPage';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../shared/components/ui/table';
import { EmptyNote, OpsEmpty } from '../shared/components/ui/ops';
import { useKept } from '../shared/navigation/address';

type Table = { title: string; head: string[]; rows: (string | number)[][] };

const TENDER = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', ROOM: 'Room' } as const;
const KIND = { VOID: 'Void', DISCOUNT: 'Discount', REFUND: 'Refund' } as const;
const TYPE: Record<string, string> = { DINE_IN: 'Dine in', DELIVERY: 'Delivery', ROOM: 'Room', PICK_UP: 'Other' };

const money = (value: string) => formatCurrency(Number(value));
const when = (at: number) => `${showDay(at)}, ${clock(at)}`;
/** A leading = + - @ would be run as a formula by a spreadsheet, and names and reasons are typed by people. */
const csvCell = (value: string | number) => `"${String(value).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

function download(tables: Table[], name: string) {
  const text = tables.map((table) => [[table.title], table.head, ...table.rows].map((row) => row.map(csvCell).join(',')).join('\r\n')).join('\r\n\r\n');
  // The mark at the start tells Excel the file is UTF-8, so the rupee sign survives.
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const sales = (title: string, head: string, groups: PosSalesGroup[], label = (name: string) => name): Table => ({
  title,
  head: [head, 'Bills', 'Sales'],
  rows: groups.map((group) => [label(group.name), group.bills, money(group.sales)]),
});

function tablesOf(report: PosReport): Table[] {
  const open: Table[] = [
    sales('Sales by outlet', 'Outlet', report.byOutlet),
    sales('Sales by day', 'Day', report.byDay),
    sales('Sales by hour', 'Hour', report.byHour),
    sales('Sales by order type', 'Type', report.byType, (name) => TYPE[name] ?? name),
    { title: 'Items sold', head: ['Item', 'Sold', 'Sales'], rows: report.items.map((item) => [item.name, item.qty, money(item.sales)]) },
  ];
  const detail = report.financial;
  if (!detail) return open;
  return [
    ...open,
    { title: 'Tax collected', head: ['Rate', 'Taxable value', 'Tax'], rows: detail.tax.map((row) => [`${row.rate}%`, money(row.taxable), money(row.tax)]) },
    { title: 'Payments', head: ['Method', 'Amount'], rows: detail.payments.map((row) => [TENDER[row.tender], money(row.amount)]) },
    {
      title: 'Voids, discounts and refunds',
      head: ['When', 'Kind', 'What', 'Amount', 'Reason', 'By', 'Approved by'],
      rows: detail.exceptions.map((row) => [when(row.at), KIND[row.kind], row.what, row.amount ? money(row.amount) : '', row.reason, row.by, row.approvedBy ?? '']),
    },
    {
      title: 'Cash book hand-over',
      head: ['Closed', 'Outlet', 'By', 'Float', 'Expected', 'Counted', 'Difference', 'Handed over', 'Entry'],
      rows: detail.shifts.map((shift) => [
        when(shift.closedAt),
        shift.outlet,
        shift.closedBy ?? '',
        money(shift.openingFloat),
        money(shift.expected),
        money(shift.counted),
        money(shift.variance),
        shift.handedOver ? money(shift.handedOver) : 'Not yet',
        shift.entry ?? '',
      ]),
    },
  ];
}

export function PosReportsPage() {
  const { me, can } = useAuth();
  const { outlets } = usePos();
  const propertyId = me?.activePropertyId ?? '';
  const [from, setFrom] = useKept('from', todayIso());
  const [to, setTo] = useKept('to', todayIso());
  const [outletId, setOutletId] = useKept('outlet', '');
  /** The answer and what was asked for it, so an old answer is never shown under new dates. */
  const [answer, setAnswer] = useState<{ asked: string; report?: PosReport; problem?: string }>({ asked: '' });
  const asked = JSON.stringify([propertyId, from, to, outletId]);

  useEffect(() => {
    if (!from || !to) return;
    let current = true;
    posApi.reports(propertyId, { from, to, outletId: outletId || undefined }).then(
      (report) => current && setAnswer({ asked, report }),
      (error: Error) => current && setAnswer({ asked, problem: error.message }),
    );
    return () => {
      current = false;
    };
  }, [asked, propertyId, from, to, outletId]);

  const report = answer.asked === asked ? answer.report : undefined;
  const problem = answer.asked === asked ? answer.problem : undefined;
  const tables = report ? tablesOf(report) : [];

  return (
    <PosPage
      title="POS reports"
      subtitle="Sales, tax, payments and the cash handed over"
      action={
        can('report.export') && (
          <Button variant="secondary" disabled={!report} icon={<Lucide.Download size={16} />} onClick={() => download(tables, `pos-report-${from}-to-${to}.csv`)}>
            Export CSV
          </Button>
        )
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <Field label="From">
          <TextField type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To">
          <TextField type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Outlet">
          <SelectField value={outletId} onChange={(e) => setOutletId(e.target.value)}>
            <option value="">All outlets</option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </SelectField>
        </Field>
      </div>
      {problem && <OpsEmpty icon={Lucide.TriangleAlert} title="The report could not be loaded" hint={problem} />}
      {!report && !problem && <p className="text-label text-ink-secondary">Loading…</p>}
      {report && (
        <>
          <SummaryStrip
            label="Totals"
            items={[
              { label: 'Sales', value: money(report.totals.sales), hint: 'After refunds', tone: 'success' },
              { label: 'Billed', value: money(report.totals.billed), hint: `${report.totals.bills} bills`, tone: 'primary' },
              { label: 'Refunded', value: money(report.totals.refunded), hint: `${report.totals.refunds} bills`, tone: 'danger' },
              { label: 'Discounts', value: money(report.totals.discounts), hint: 'Given', tone: 'warning' },
            ]}
          />
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {tables.map((table) => (
              <Card key={table.title} className={table.head.length > 3 ? 'lg:col-span-2' : undefined}>
                <CardTitle title={table.title} />
                {table.rows.length === 0 ? (
                  <EmptyNote>Nothing in these dates</EmptyNote>
                ) : (
                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {table.head.map((head) => (
                            <TableHeaderCell key={head}>
                              {head}
                            </TableHeaderCell>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {table.rows.map((row, index) => (
                          <TableRow key={index}>
                            {row.map((cell, at) => (
                              <TableCell key={at} className="whitespace-nowrap text-ink">
                                {cell}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Card>
            ))}
          </div>
        </>
      )}
    </PosPage>
  );
}
