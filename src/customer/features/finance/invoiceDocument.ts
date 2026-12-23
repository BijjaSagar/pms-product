import { formatCurrency } from '../../../shared/utils/currency';
import { amountInWords, formatInvoiceDate, formatInvoiceDateTime, type InvoiceCopyLabel, type InvoiceDocumentData } from './invoiceUtils';

export interface InvoiceDocumentOptions {
  copyLabel: InvoiceCopyLabel;
  logoDataUrl?: string | null;
  /** The hotel's theme colour, for the few accents on the page. */
  accent?: string | null;
}

/** The A4 page at 96 dpi, so the preview is laid out exactly as the paper is. */
export const INVOICE_PAGE_WIDTH = 794;

function e(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* The page prints on white whatever the app theme is, so its greys are fixed here. */
const STYLES = `
  @page { size: A4 portrait; margin: 0; }
  :root {
    --ink: #14181f; /* palette-allow */
    --text: #3d4551; /* palette-allow */
    --soft: #6a7381; /* palette-allow */
    --line: #dfe3e8; /* palette-allow */
    --tint: #f6f7f9; /* palette-allow */
    --paper: #ffffff; /* palette-allow */
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: Manrope, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 10.5px; line-height: 1.5; color: var(--text); background: var(--paper);
    font-variant-numeric: tabular-nums;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  table { width: 100%; border-collapse: collapse; }
  /* The page has no margin of its own, which keeps the browser's date and address lines off the bill.
     These rows repeat on every sheet and give the margin back. */
  .page > thead td { height: 12mm; }
  .page > tfoot td { height: 9mm; }
  .page > tbody > tr > td { padding: 0 15mm; vertical-align: top; }
  .sheet { display: flex; flex-direction: column; min-height: 274mm; }
  .grow { flex: 1; }
  .bar { position: absolute; top: 0; left: 0; right: 0; height: 5px; background: var(--accent); }

  .head { display: flex; justify-content: space-between; gap: 32px; }
  .brand { display: flex; gap: 14px; min-width: 0; }
  .brand img { max-height: 60px; max-width: 130px; object-fit: contain; }
  .hotel { font-size: 20px; line-height: 1.2; font-weight: 800; letter-spacing: -0.02em; color: var(--ink); margin-bottom: 4px; overflow-wrap: anywhere; }
  .kind { flex: none; text-align: right; }
  .kind h2 { font-size: 22px; line-height: 1.15; font-weight: 700; letter-spacing: -0.02em; color: var(--accent); }
  .copy { margin-top: 4px; font-size: 9px; font-weight: 600; color: var(--soft); }

  .facts { display: flex; margin-top: 18px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .facts > div { flex: 1 1 auto; padding: 9px 16px; border-left: 1px solid var(--line); }
  .facts > div:first-child { padding-left: 0; border-left: 0; }
  .facts > div:last-child { padding-right: 0; text-align: right; }
  .label { display: block; font-size: 9px; font-weight: 600; color: var(--soft); }
  .value { display: block; margin-top: 1px; font-size: 12px; font-weight: 700; color: var(--ink); white-space: nowrap; }

  .parties { display: grid; grid-template-columns: 1fr 1.15fr; gap: 40px; margin-top: 18px; }
  h3 { margin-bottom: 7px; font-size: 11px; font-weight: 700; color: var(--accent); }
  .name { font-size: 14px; font-weight: 700; color: var(--ink); overflow-wrap: anywhere; }
  .kv { display: grid; grid-template-columns: 92px 1fr; gap: 3px 12px; }
  .kv dt { color: var(--soft); }
  .kv dd { font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
  b { font-weight: 700; color: var(--ink); }

  .items { margin-top: 18px; }
  .items th, .items td { padding: 7px 8px; text-align: left; vertical-align: top; }
  .items th { font-size: 9.5px; font-weight: 700; color: var(--ink); background: var(--tint); border-bottom: 1.5px solid var(--accent); white-space: nowrap; }
  .items td { border-bottom: 1px solid var(--line); }
  .items tr, .slabs tr { break-inside: avoid; }
  .items .n { text-align: right; white-space: nowrap; }
  .items .d { white-space: nowrap; }
  .items .what { font-size: 11.5px; font-weight: 700; color: var(--ink); overflow-wrap: anywhere; }
  .sub { font-size: 9.5px; color: var(--soft); }
  .strong { font-weight: 700; color: var(--ink); }
  .none { padding: 18px 8px !important; text-align: center !important; color: var(--soft); }

  .sum { display: grid; grid-template-columns: 1fr 270px; gap: 32px; margin-top: 16px; break-inside: avoid; }
  .slabs th, .slabs td { padding: 5px 0 5px 10px; text-align: right; white-space: nowrap; font-size: 9.5px; border-bottom: 1px solid var(--line); }
  .slabs th { font-weight: 600; color: var(--soft); }
  .slabs th:first-child, .slabs td:first-child { padding-left: 0; text-align: left; }
  .words { margin-top: 14px; }
  .words b { display: block; font-size: 11px; }
  .row { display: flex; justify-content: space-between; gap: 16px; padding: 4px 12px; }
  .row span:last-child { font-weight: 600; color: var(--ink); white-space: nowrap; }
  .total { margin-top: 6px; padding: 9px 12px; border-top: 1.5px solid var(--ink); font-size: 13px; font-weight: 800; color: var(--ink); }
  .total span:last-child { font-weight: 800; }
  .due { margin-top: 8px; padding: 11px 12px; border-radius: 4px; background: var(--accent); color: var(--paper); font-size: 14px; font-weight: 800; }
  .due span:last-child { font-weight: 800; color: var(--paper); }

  .paid { margin-top: 18px; }
  /* The signatures never reach a new sheet on their own. */
  .end { padding-top: 12px; break-inside: avoid; }
  .notes { font-size: 9.5px; color: var(--soft); text-wrap: pretty; }
  .notes p + p { margin-top: 3px; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 90px; margin-top: 12px; }
  .sign div { padding-top: 42px; }
  .sign p { padding-top: 6px; border-top: 1px solid var(--soft); }
  .sign div:last-child { padding-top: 0; }
  .sign .for { height: 42px; font-weight: 700; color: var(--ink); }
  .foot { display: flex; justify-content: space-between; gap: 24px; margin-top: 14px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 9.5px; color: var(--soft); }
`;

/** The whole bill as one page of HTML. The preview shows it and the printer gets the same thing. */
export function invoiceHtml(doc: InvoiceDocumentData, { copyLabel, logoDataUrl, accent }: InvoiceDocumentOptions): string {
  const money = (value: number) => e(formatCurrency(value, doc.property.currencyCode));
  const proforma = doc.documentKind === 'PROFORMA INVOICE';
  const title = proforma ? 'Proforma invoice' : doc.isIndiaGst ? 'Tax invoice' : 'Invoice';
  const copy = copyLabel.charAt(0) + copyLabel.slice(1).toLowerCase();
  const forGuest = copyLabel === 'ORIGINAL FOR RECIPIENT';
  const tax = doc.isIndiaGst ? 'GST' : 'Tax';
  const discounted = doc.discountTotal > 0;
  // Said on the line only when it tells charges apart; otherwise the note at the bottom covers all of them.
  const mixed = doc.lines.some((line) => line.isPending) && doc.lines.some((line) => !line.isPending);
  const color = accent && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\))$/i.test(accent.trim()) ? accent.trim() : 'var(--ink)';

  const due = doc.balance < 0 ? 'Credit balance' : doc.balance === 0 && doc.grandTotal > 0 ? 'Paid in full' : 'Balance due';
  const guests = doc.adults === null
    ? null
    : `${doc.adults} adult${doc.adults === 1 ? '' : 's'}${doc.children ? `, ${doc.children} child${doc.children === 1 ? '' : 'ren'}` : ''}`;
  const facts: Array<[string, string]> = [
    [proforma ? 'Proforma no.' : 'Invoice no.', doc.invoiceNumber],
    ['Date', formatInvoiceDate(doc.invoiceDate)],
    ['Booking', doc.bookingCode],
  ];
  const stay: Array<[string, string | null]> = [
    ['Check-in', formatInvoiceDate(doc.checkIn)],
    ['Check-out', `${formatInvoiceDate(doc.checkOut)} (${doc.nights} night${doc.nights === 1 ? '' : 's'})`],
    [doc.roomNumbers.length > 1 ? 'Rooms' : 'Room', [doc.roomNumbers.join(', ') || 'Not assigned yet', doc.roomCategories.join(', ')].filter(Boolean).join(' · ')],
    ['Guests', guests],
    ['Rate plan', [doc.ratePlan, doc.mealPlan].filter(Boolean).join(' · ') || null],
    [doc.isIndiaGst ? 'Place of supply' : 'Location', [doc.property.state, doc.property.country].filter(Boolean).join(', ') || null],
  ];
  const contact = [doc.property.phone, doc.property.website].filter((part): part is string => Boolean(part));

  // "Restaurant bill 12 · Restaurant (GST 5%)": the part after the dot goes on the smaller line below.
  const parts = (description: string) => {
    const [what = '', ...rest] = description.split(' · ');
    return `<div class="what">${e(what)}</div>${rest.length ? `<div class="sub">${e(rest.join(' · '))}</div>` : ''}`;
  };
  const lines = doc.lines.map((line, index) => `
    <tr>
      <td class="sub">${index + 1}</td>
      <td>
        ${parts(line.description)}
        ${line.stay ? `<div class="sub">${e(line.stay)}</div>` : ''}
        ${mixed && line.isPending ? '<div class="sub">To be posted at check-out</div>' : ''}
      </td>
      <td class="d">${e(formatInvoiceDate(line.date))}</td>
      ${doc.isIndiaGst ? `<td>${e(line.sacCode)}</td>` : ''}
      <td class="n">${money(line.amount)}</td>
      ${discounted ? `<td class="n">${line.discountAmount > 0 ? `−${money(line.discountAmount)}` : '—'}</td>` : ''}
      <td class="n">${money(line.taxAmount)}<div class="sub">${line.taxRate}%</div></td>
      <td class="n strong">${money(line.lineTotal)}</td>
    </tr>`).join('');

  const slabs = doc.taxSlabs.filter((slab) => slab.taxAmount !== 0).map((slab) => `
    <tr>
      <td class="strong">${slab.taxRate}%</td>
      <td>${money(slab.taxableValue)}</td>
      ${doc.isIndiaGst ? `<td>${money(slab.cgstAmount)}</td><td>${money(slab.sgstAmount)}</td>` : ''}
      <td class="strong">${money(slab.taxAmount)}</td>
    </tr>`).join('');

  const payments = doc.payments.map((payment) => `
    <tr>
      <td class="d">${e(formatInvoiceDateTime(payment.date))}</td>
      <td class="strong">${payment.kind === 'REFUND' ? 'Refund' : 'Payment'} · ${e(payment.mode)}</td>
      <td>${e(payment.reference || '—')}</td>
      ${forGuest ? '' : `<td>${e(payment.receivedBy || '—')}</td>`}
      <td class="n strong">${payment.kind === 'REFUND' ? '−' : ''}${money(payment.amount)}</td>
    </tr>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${e(doc.invoiceNumber)} - ${e(doc.property.name)}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@200..800&display=swap" />
  <style>${STYLES} :root { --accent: ${color}; }</style>
</head>
<body>
<div class="bar"></div>
<table class="page">
<thead><tr><td></td></tr></thead>
<tfoot><tr><td></td></tr></tfoot>
<tbody><tr><td><div class="sheet">
  <header class="head">
    <div class="brand">
      ${logoDataUrl ? `<img src="${e(logoDataUrl)}" alt="" />` : ''}
      <div>
        <h1 class="hotel">${e(doc.property.name)}</h1>
        ${doc.property.addressLines.map((line) => `<div>${e(line)}</div>`).join('')}
        ${contact.length ? `<div>${contact.map(e).join(' · ')}</div>` : ''}
        ${doc.property.gstn ? `<div>${doc.isIndiaGst ? 'GSTIN' : 'Tax no.'} <b>${e(doc.property.gstn)}</b></div>` : ''}
      </div>
    </div>
    <div class="kind">
      <h2>${title}</h2>
      <div class="copy">${e(copy)}</div>
    </div>
  </header>

  <section class="facts">
    ${facts.map(([label, value]) => `<div><span class="label">${label}</span><span class="value">${e(value)}</span></div>`).join('')}
    <div><span class="label">${due}</span><span class="value">${money(Math.abs(due === 'Paid in full' ? doc.grandTotal : doc.balance))}</span></div>
  </section>

  <section class="parties">
    <div>
      <h3>Billed to</h3>
      <div class="name">${e(doc.billedToName)}</div>
      ${doc.billedToGstin ? `<div>${doc.isIndiaGst ? 'GSTIN' : 'Tax no.'} <b>${e(doc.billedToGstin)}</b></div>` : ''}
      ${doc.payer === 'COMPANY' ? `<div>Guest: <b>${e(doc.guestName)}</b></div>` : ''}
      ${[doc.billedToAddress, doc.billedToPhone, doc.billedToEmail].filter((part): part is string => Boolean(part)).map((part) => `<div>${e(part)}</div>`).join('')}
    </div>
    <div>
      <h3>Stay details</h3>
      <dl class="kv">${stay.map(([label, value]) => (value ? `<dt>${label}</dt><dd>${e(value)}</dd>` : '')).join('')}</dl>
    </div>
  </section>

  <table class="items">
    <thead><tr>
      <th>#</th><th style="width:36%">Description</th><th>Date</th>${doc.isIndiaGst ? '<th>SAC</th>' : ''}
      <th class="n">Amount</th>${discounted ? '<th class="n">Discount</th>' : ''}<th class="n">${tax}</th><th class="n">Total</th>
    </tr></thead>
    <tbody>${lines || '<tr><td colspan="8" class="none">No charges on this folio yet.</td></tr>'}</tbody>
  </table>

  <section class="sum">
    <div>
      ${slabs ? `<h3>${tax} summary</h3>
      <table class="slabs">
        <thead><tr><th>Rate</th><th>Taxable value</th>${doc.isIndiaGst ? '<th>CGST</th><th>SGST</th>' : ''}<th>Total ${tax === 'GST' ? 'GST' : 'tax'}</th></tr></thead>
        <tbody>${slabs}</tbody>
      </table>` : ''}
      <div class="words"><span class="label">Amount in words</span><b>${e(amountInWords(doc.grandTotal, doc.property.currencyCode))}</b></div>
    </div>
    <div>
      <div class="row"><span>Charges</span><span>${money(doc.grossTotal)}</span></div>
      ${discounted ? `<div class="row"><span>Discount</span><span>−${money(doc.discountTotal)}</span></div>
      <div class="row"><span>Taxable value</span><span>${money(doc.taxableTotal)}</span></div>` : ''}
      ${doc.isIndiaGst && doc.taxTotal !== 0
        ? `<div class="row"><span>CGST</span><span>${money(doc.taxSlabs.reduce((sum, slab) => sum + slab.cgstAmount, 0))}</span></div>
      <div class="row"><span>SGST</span><span>${money(doc.taxSlabs.reduce((sum, slab) => sum + slab.sgstAmount, 0))}</span></div>`
        : `<div class="row"><span>${tax}</span><span>${money(doc.taxTotal)}</span></div>`}
      <div class="row total"><span>Grand total</span><span>${money(doc.grandTotal)}</span></div>
      ${doc.payments.length || doc.paidTotal !== 0 ? `<div class="row"><span>Received</span><span>${doc.paidTotal > 0 ? '−' : ''}${money(Math.abs(doc.paidTotal))}</span></div>` : ''}
      <div class="row due"><span>${due}</span><span>${money(Math.abs(doc.balance))}</span></div>
    </div>
  </section>

  ${payments ? `<section class="paid">
    <h3>Payments</h3>
    <table class="items" style="margin-top:0">
      <thead><tr><th>Date</th><th>Mode</th><th>Reference</th>${forGuest ? '' : '<th>Received by</th>'}<th class="n">Amount</th></tr></thead>
      <tbody>${payments}</tbody>
    </table>
  </section>` : ''}

  <div class="grow"></div>

  <div class="end">
  <section class="notes">
    ${proforma ? `<p><b>This is a proforma invoice, not a tax invoice.</b> The final invoice is issued at check-out and may include charges added during the stay.</p>` : ''}
    <p>We declare that this invoice shows the actual price of the services and that all particulars are true and correct.${doc.property.city ? ` Subject to ${e(doc.property.city)} jurisdiction.` : ''}</p>
  </section>
  <section class="sign">
    <div><p>${doc.payer === 'COMPANY' ? 'Company representative' : 'Guest'} signature</p></div>
    <div><div class="for" style="padding:0">For ${e(doc.property.name)}</div><p>Authorised signatory</p></div>
  </section>
  <footer class="foot"><span>Thank you for staying with us.</span><span>${e(doc.invoiceNumber)}</span></footer>
  </div>
</div></td></tr></tbody>
</table>
</body>
</html>`;
}

/** Prints from a hidden frame, so nothing of the app around it reaches the paper. */
export function printInvoiceDocument(doc: InvoiceDocumentData, options: InvoiceDocumentOptions): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return;
  }
  win.document.open();
  win.document.write(invoiceHtml(doc, options));
  win.document.close();

  let started = false;
  const print = () => {
    if (started) return;
    started = true;
    win.addEventListener('afterprint', () => window.setTimeout(() => frame.remove(), 500), { once: true });
    win.focus();
    win.print();
    // Some browsers never report the end of printing for a frame.
    window.setTimeout(() => frame.remove(), 60_000);
  };
  const whenReady = () => void win.document.fonts.ready.then(() => window.setTimeout(print, 60));
  if (win.document.readyState === 'complete') whenReady();
  else frame.addEventListener('load', whenReady, { once: true });
  // The font comes from the network; the bill prints without it rather than not at all.
  window.setTimeout(print, 2500);
}
