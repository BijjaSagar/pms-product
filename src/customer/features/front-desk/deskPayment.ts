import { PAYMENT_METHODS } from '../reservations/stayStep';

export interface PaymentDraft { amount: string; method: string; reference: string }
export const newPayment = (amount: string | number): PaymentDraft => ({ amount: Number(amount) > 0 ? String(Number(amount)) : '', method: PAYMENT_METHODS[1]!, reference: '' });
export const paymentReady = ({ amount, method, reference }: PaymentDraft): boolean => Number(amount) > 0 && (method === 'Cash' || reference.trim() !== '');
