import type { PayMethod, Sale, Shift } from './posData';

/** Money taken by one method on bills that were not refunded. */
export const takenBy = (sales: Sale[], method: PayMethod): number =>
  sales
    .filter((sale) => !sale.refunded)
    .flatMap((sale) => sale.payments)
    .filter((payment) => payment.method === method)
    .reduce((sum, payment) => sum + payment.amount, 0);

/** Sales made since the shift opened carry a higher bill number than the ones before it. */
export interface OpenShift extends Shift {
  afterBill: number;
}

export const expectedCash = (shift: OpenShift, sales: Sale[]): number =>
  shift.float + takenBy(sales.filter((sale) => sale.number > shift.afterBill), 'Cash');
