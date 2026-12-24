/** Wording and classes shared by the hotel and POS dashboards. */

export const TABLE_CLASS =
  'pms-table w-full min-w-[580px] [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2 [&_th:last-child]:pr-4 [&_td:last-child]:pr-4';

export const longDate = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
