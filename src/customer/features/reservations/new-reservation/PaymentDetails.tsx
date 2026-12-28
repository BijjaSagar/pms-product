import { Badge, Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { formatINR } from '../../../../shared/utils/currency';
import { showDateTime } from '../../../../shared/utils/date';
import type { BookingPayment } from './types';

/** Every payment on the booking, with what has been paid against the bill. */
export function PaymentDetails({ payments, paid, due, outstanding }: { payments: BookingPayment[]; paid: number; due: number; outstanding: number }) {
  const partly = paid > 0 && outstanding > 0;
  return (
    <Card className="flex flex-col gap-3">
      <CardTitle
        title="Payment details"
        subtitle={partly ? `${formatINR(paid)} paid of ${formatINR(due)}, ${formatINR(outstanding)} left to pay` : `${formatINR(paid)} paid`}
        action={paid > 0 ? <Badge tone={partly ? 'warning' : 'success'}>{partly ? 'Partly paid' : 'Paid in full'}</Badge> : undefined}
      />
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Payment ID</TableHeaderCell>
              <TableHeaderCell>Date and time</TableHeaderCell>
              <TableHeaderCell>Payment mode</TableHeaderCell>
              <TableHeaderCell>Reference</TableHeaderCell>
              <TableHeaderCell className="text-right">Amount</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="tnum whitespace-nowrap font-medium text-ink">
                  {payment.code ?? <span className="font-normal text-ink-secondary">Given on saving</span>}
                </TableCell>
                <TableCell className="tnum whitespace-nowrap">{payment.at ? showDateTime(payment.at) : '—'}</TableCell>
                <TableCell className="whitespace-nowrap">{payment.amount < 0 ? `Refund, ${payment.method}` : payment.method}</TableCell>
                <TableCell className="tnum">{payment.ref || '—'}</TableCell>
                <TableCell className={`tnum whitespace-nowrap text-right font-semibold ${payment.amount < 0 ? 'text-danger-text' : 'text-ink'}`}>
                  {payment.amount < 0 ? `−${formatINR(-payment.amount)}` : formatINR(payment.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}
