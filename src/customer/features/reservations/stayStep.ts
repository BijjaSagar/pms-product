export type StayStep = 'Check in' | 'Check out';

/** The step a booking is ready for, from its status as the server or a screen words it; null when there is none or it is not allowed. */
export function stayStepOf(status: string, can: (permission: string) => boolean): StayStep | null {
  const key = status.toUpperCase().replace(/\W/g, '_');
  if (key === 'CONFIRMED') return can('stay.check-in') ? 'Check in' : null;
  if (key === 'CHECKED_IN') return can('stay.check-out') ? 'Check out' : null;
  return null;
}

export const PAYMENT_METHODS = ['Cash', 'UPI / QR', 'Card', 'Bank transfer'];
/** The choice not to pay the guest back at once. */
export const REFUND_LATER = 'later';

/** Whether a refusal is one that this person may go past by giving a reason. */
export const needsReason = (message: string): boolean => /You can allow it with a reason\.$/.test(message);
export const withoutHint = (message: string): string => message.replace(/ You can allow it with a reason\.$/, '');
