import type { PayMethod, Sale } from './posData';

/** Money taken by one method on bills that were not refunded. */
export const takenBy = (sales: Sale[], method: PayMethod): number =>
  sales
    .filter((sale) => !sale.refunded)
    .flatMap((sale) => sale.payments)
    .filter((payment) => payment.method === method)
    .reduce((sum, payment) => sum + payment.amount, 0);
