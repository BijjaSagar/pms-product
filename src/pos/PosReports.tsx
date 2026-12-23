import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Card, CardTitle, TableContainer } from '../shared/components/ui/display';
import { Field } from '../shared/components/ui/controls';
import { Button, SelectField, TextField } from '../shared/components/ui/primitives';
import { SummaryStrip } from '../shared/components/ui/SummaryStrip';
import { useAuth } from '../shared/features/auth/AuthContext';
import { posApi, type PosReport, type PosSalesGroup } from '../shared/services/posApi';
import { formatCurrency } from '../shared/utils/currency';
import { todayIso } from '../shared/utils/date';
import { usePos } from './posContext';
import { clock } from './posData';
import { Empty, PosPage } from './PosPage';

type Table = { title: string; icon: Lucide.LucideIcon; head: string[]; rows: (string | number)[][] };

const TABLE_CLASS = 'pms-table w-full [&_th]:px-3 [&_th]:py-2.5 [&_td]:px-3 [&_td]:py-2.5';
const TENDER = { CASH: 'Cash', CARD: 'Card', UPI: 'UPI', ROOM: 'Room' } as const;
const KIND = { VOID: 'Void', DISCOUNT: 'Discount', REFUND: 'Refund' } as const;
const TYPE: Record<string, string> = { DINE_IN: 'Dine in', DELIVERY: 'Delivery', ROOM: 'Room', PICK_UP: 'Other' };

const money = (value: string) => formatCurrency(Number(value));
const when = (at: number) => `${new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ${clock(at)}`;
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

const sales = (title: string, icon: Lucide.LucideIcon, head: string, groups: PosSalesGroup[], label = (name: string) => name): Table => ({
  title,
  icon,
  head: [head, 'Bills', 'Sales'],
  rows: groups.map((group) => [label(group.name), group.bills, money(group.sales)]),
});

function tablesOf(report: PosReport): Table[] {
  const open: Table[] = [
    sales('Sales by outlet', Lucide.Store, 'Outlet', report.byOutlet),
    sales('Sales by day', Lucide.CalendarDays, 'Day', report.byDay),
    sales('Sales by hour', Lucide.Clock, 'Hour', report.byHour),
    sales('Sales by order type', Lucide.Armchair, 'Type', report.byType, (name) => TYPE[name] ?? name),
    { title: 'Items sold', icon: Lucide.Flame, head: ['Item', 'Sold', 'Sales'], rows: report.items.map((item) => [item.name, item.qty, money(item.sales)]) },
  ];
  const detail = report.financial;
  if (!detail) return open;
  return [
    ...open,
    { title: 'Tax collected', icon: Lucide.Percent, head: ['Rate', 'Taxable value', 'Tax'], rows: detail.tax.map((row) => [`${row.rate}%`, money(row.taxable), money(row.tax)]) },
    { title: 'Payments', icon: Lucide.Wallet, head: ['Method', 'Amount'], rows: detail.payments.map((row) => [TENDER[row.tender], money(row.amount)]) },
    {
      title: 'Voids, discounts and refunds',
      icon: Lucide.TriangleAlert,
      head: ['When', 'Kind', 'What', 'Amount', 'Reason', 'By', 'Approved by'],
      rows: detail.exceptions.map((row) => [when(row.at), KIND[row.kind], row.what, row.amount ? money(row.amount) : '', row.reason, row.by, row.approvedBy ?? '']),
    },
    {
      title: 'Cash book hand-over',
      icon: Lucide.BookOpen,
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
  const [from, setFrom] = useState(todayIso);
  const [to, setTo] = useState(todayIso);
  const [outletId, setOutletId] = useState('');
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
      icon={Lucide.ChartColumn}
      title="POS Reports"
      subtitle="Sales, tax, payments and the cash handed over"
      action={
        can('report.export') && (
          <Button variant="secondary" disabled={!report} icon={<Lucide.Download size={14} />} onClick={() => download(tables, `pos-report-${from}-to-${to}.csv`)}>
            Export CSV
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-3">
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
      {problem && <Empty icon={Lucide.TriangleAlert} title="The report could not be loaded" hint={problem} />}
      {!report && !problem && <p className="text-label text-ink-secondary">Loading…</p>}
      {report && (
        <>
          <SummaryStrip
            label="Totals"
            items={[
              { label: 'Sales', value: money(report.totals.sales), hint: 'After refunds', icon: Lucide.IndianRupee, tone: 'success' },
              { label: 'Billed', value: money(report.totals.billed), hint: `${report.totals.bills} bills`, icon: Lucide.ReceiptText, tone: 'primary' },
              { label: 'Refunded', value: money(report.totals.refunded), hint: `${report.totals.refunds} bills`, icon: Lucide.Undo2, tone: 'danger' },
              { label: 'Discounts', value: money(report.totals.discounts), hint: 'Given', icon: Lucide.Percent, tone: 'warning' },
            ]}
          />
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {tables.map((table) => (
              <Card key={table.title} className={table.head.length > 3 ? 'lg:col-span-2' : undefined}>
                <CardTitle title={table.title} icon={table.icon} />
                <div className="mt-3">
                  {table.rows.length === 0 ? (
                    <Empty icon={table.icon} title="Nothing here" hint="Nothing in these dates." />
                  ) : (
                    <TableContainer>
                      <table className={TABLE_CLASS}>
                        <thead>
                          <tr>
                            {table.head.map((head) => (
                              <th key={head} className="whitespace-nowrap text-label font-semibold">
                                {head}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.map((row, index) => (
                            <tr key={index}>
                              {row.map((cell, at) => (
                                <td key={at} className="whitespace-nowrap text-ink">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableContainer>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </PosPage>
  );
}
