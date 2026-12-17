import * as Lucide from 'lucide-react';
import { Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { formatCurrency } from '../../../shared/utils/currency';
import { todayIso } from '../../../shared/utils/date';
import { Empty } from '../dashboard/dashboardParts';
import { TABLE_CLASS } from '../dashboard/dashboardText';
import { usePos } from './posContext';
import { TAX_CATEGORIES, billOf, saleTotal } from './posData';
import { takenBy } from './posMath';
import { PosPage } from './PosPage';

type Report = { title: string; icon: Lucide.LucideIcon; head: string[]; rows: (string | number)[][] };

const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

function download(reports: Report[]) {
  const text = reports.map((report) => [[report.title], report.head, ...report.rows].map((row) => row.map(csvCell).join(',')).join('\r\n')).join('\r\n\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `pos-sample-report-${todayIso()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function PosReportsPage() {
  const { can } = useAuth();
  const { sales, outlets, closedShifts } = usePos();
  const kept = sales.filter((sale) => !sale.refunded);
  const bills = kept.map((sale) => billOf(sale.items, sale.discount));

  const sold = new Map<string, number>();
  for (const item of kept.flatMap((sale) => sale.items)) sold.set(item.name, (sold.get(item.name) ?? 0) + item.qty);

  const reports: Report[] = [
    {
      title: 'Sales by outlet',
      icon: Lucide.Store,
      head: ['Outlet', 'Bills', 'Sales'],
      rows: outlets.map((outlet) => {
        const own = kept.filter((sale) => sale.outletId === outlet.id);
        return [outlet.name, own.length, formatCurrency(own.reduce((sum, sale) => sum + saleTotal(sale), 0))];
      }),
    },
    {
      title: 'Tax collected',
      icon: Lucide.Percent,
      head: ['Category', 'Taxable value', 'Tax'],
      rows: TAX_CATEGORIES.map((category) => {
        const lines = bills.flatMap((bill) => bill.taxes).filter((tax) => tax.id === category.id);
        return [category.label, formatCurrency(lines.reduce((sum, tax) => sum + tax.taxable, 0)), formatCurrency(lines.reduce((sum, tax) => sum + tax.tax, 0))];
      }),
    },
    {
      title: 'Payments',
      icon: Lucide.Wallet,
      head: ['Method', 'Amount'],
      rows: (['Cash', 'Card', 'UPI', 'Room'] as const).map((method) => [method === 'Room' ? 'Charged to room' : method, formatCurrency(takenBy(sales, method))]),
    },
    {
      title: 'Items sold',
      icon: Lucide.Flame,
      head: ['Item', 'Sold'],
      rows: [...sold].sort((a, b) => b[1] - a[1]),
    },
    {
      title: 'Cash book hand-over',
      icon: Lucide.BookOpen,
      head: ['Shift', 'By', 'Float', 'Expected', 'Counted', 'Difference'],
      rows: closedShifts.map((shift) => [
        `${shift.openedAt} to ${shift.closedAt}`,
        shift.openedBy,
        formatCurrency(shift.float),
        formatCurrency(shift.expected),
        formatCurrency(shift.counted),
        formatCurrency(shift.counted - shift.expected),
      ]),
    },
  ];

  return (
    <PosPage icon={Lucide.ChartColumn} title="POS Reports" subtitle="Sales, tax, payments and the cash handed over">
      {can('report.export') && (
        <div className="flex justify-end">
          <Button variant="secondary" icon={<Lucide.Download size={14} />} onClick={() => download(reports)}>
            Export CSV
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {reports.map((report) => (
          <Card key={report.title}>
            <CardTitle title={report.title} icon={report.icon} />
            <div className="mt-3">
              {report.rows.length === 0 ? (
                <Empty icon={report.icon} title="Nothing yet" hint="A closed shift shows here." />
              ) : (
                <TableContainer>
                  <table className={TABLE_CLASS.replace('min-w-[580px]', '')}>
                    <thead>
                      <tr>
                        {report.head.map((head) => (
                          <th key={head} className="whitespace-nowrap text-label font-semibold">
                            {head}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row, index) => (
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
    </PosPage>
  );
}
