export interface CsvTable {
  title: string;
  head: string[];
  rows: (string | number)[][];
}

/** A leading = + - @ would be run as a formula by a spreadsheet, and names and reasons are typed by people. */
const csvCell = (value: string | number) => `"${String(value).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

/** Saves the tables as one CSV file, one under the other. */
export function download(tables: CsvTable[], name: string) {
  const text = tables.map((table) => [[table.title], table.head, ...table.rows].map((row) => row.map(csvCell).join(',')).join('\r\n')).join('\r\n\r\n');
  // The mark at the start tells Excel the file is UTF-8, so the rupee sign survives.
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
