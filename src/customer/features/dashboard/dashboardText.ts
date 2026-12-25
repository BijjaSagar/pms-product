/** Wording shared by the hotel and POS dashboards. */

export const longDate = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
