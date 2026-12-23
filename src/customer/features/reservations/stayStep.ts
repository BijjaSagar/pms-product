export type StayStep = 'Check in' | 'Check out';

/** The step a booking is ready for, from its status as the server or a screen words it; null when there is none or it is not allowed. */
export function stayStepOf(status: string, can: (permission: string) => boolean): StayStep | null {
  const key = status.toUpperCase().replace(/\W/g, '_');
  if (key === 'CONFIRMED') return can('stay.check-in') ? 'Check in' : null;
  if (key === 'CHECKED_IN') return can('stay.check-out') ? 'Check out' : null;
  return null;
}
