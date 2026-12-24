import type { Invoice } from '../../../shared/services/stayApi';
import { printHtml } from '../../../shared/utils/printHtml';
import { hotelClock, rupees } from './deskText';

const e = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const fullDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const cents = (value: string | number) => Math.round(Number(value) * 100);

/** GST on a stay goes half to the centre and half to the state of the hotel, wherever the guest lives. */
function taxRows(invoice: Invoice): string {
  const rates = new Map<number, { taxable: number; tax: number }>();
  for (const line of invoice.lines) {
    const sum = rates.get(line.taxRate) ?? { taxable: 0, tax: 0 };
    rates.set(line.taxRate, { taxable: sum.taxable + cents(line.amount), tax: sum.tax + cents(line.tax) });
  }
  return [...rates].sort(([a], [b]) => a - b).map(([rate, { taxable, tax }]) => {
    const centre = Math.round(tax / 2);
    return `<tr><td>${rate}%</td><td>${rupees(taxable / 100)}</td><td>${rate / 2}% ${rupees(centre / 100)}</td><td>${rate / 2}% ${rupees((tax - centre) / 100)}</td><td>${rupees(tax / 100)}</td></tr>`;
  }).join('');
}

/** Prints an invoice exactly as it was issued: names, lines and amounts come from the invoice itself, not from the booking. */
export function printInvoice(invoice: Invoice, bookingCode: string): void {
  printHtml(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(invoice.number)}</title><style>
  :root{
    --ink: #111; /* palette-allow */
    --line: #999; /* palette-allow */
    --text: #444; /* palette-allow */
  }
  @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font:12px/1.45 system-ui,Arial,sans-serif;color:var(--ink);margin:0}
  header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid var(--ink);padding-bottom:8px}h1{font-size:18px;margin:0}h2{font-size:13px;margin:16px 0 6px}
  table{width:100%;border-collapse:collapse;margin-top:14px}td,th{border-bottom:1px dotted var(--line);padding:5px 7px;text-align:right}th{border-top:1px solid var(--ink);border-bottom:1px solid var(--ink)}td:first-child,th:first-child,.l{text-align:left}th{font-size:10px;color:var(--text)}tr{break-inside:avoid}
  .t{margin:12px 0 0 auto;width:260px}.t div{display:flex;justify-content:space-between;padding:2px 0}.t .b{font-weight:700;border-top:3px double var(--ink);margin-top:4px;padding-top:6px}p{margin:6px 0;overflow-wrap:anywhere}.x{border:2px solid var(--ink);padding:6px 10px;font-weight:700;margin-top:10px}
  </style></head><body>
  <header><div><h1>${e(invoice.seller.name)}</h1><div>${e(invoice.seller.address)}</div><div>${invoice.seller.gst ? `GSTIN ${e(invoice.seller.gst)}` : 'GST number not set'}</div></div>
  <div style="text-align:right"><b>Tax invoice</b><br>${e(invoice.number)}<br>${e(fullDay(hotelClock(invoice.issuedAt).slice(0, 10)))}<br>Booking ${e(bookingCode)}</div></header>
  ${invoice.cancelled ? `<div class="x">Cancelled: ${e(invoice.cancelled.reason)}</div>` : ''}
  <h2>Invoice to</h2><p><b>${e(invoice.billTo.name)}</b>${invoice.billTo.gst ? `<br>GSTIN ${e(invoice.billTo.gst)}` : ''}${invoice.billTo.address ? `<br>${e(invoice.billTo.address)}` : ''}</p>
  <table><tr><th>Date</th><th class="l">What</th><th>SAC</th><th>Amount</th><th>GST</th><th>Total</th></tr>${invoice.lines.map((line) => `<tr><td>${e(fullDay(line.date))}</td><td class="l">${e(line.description)}</td><td>${e(line.sac)}</td><td>${rupees(line.amount)}</td><td>${line.taxRate}% ${rupees(line.tax)}</td><td>${rupees(line.total)}</td></tr>`).join('')}</table>
  <table><tr><th>GST rate</th><th>Amount before GST</th><th>CGST</th><th>SGST</th><th>GST</th></tr>${taxRows(invoice)}</table>
  <div class="t"><div><span>Before GST</span><span>${rupees(invoice.taxable)}</span></div><div><span>GST</span><span>${rupees(invoice.tax)}</span></div><div class="b"><span>Total</span><span>${rupees(invoice.total)}</span></div></div>
  </body></html>`);
}
