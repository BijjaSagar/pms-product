import type { PropertyDetails } from '../../../shared/services/propertyApi';
import type { FolioCharge, FolioDetail, FolioPayer, FolioPayment } from '../../../shared/services/serverFolioApi';
import { formatCurrency } from '../../../shared/utils/currency';

export type InvoiceCopyLabel =
  | 'ORIGINAL FOR RECIPIENT'
  | 'DUPLICATE FOR ACCOUNTS'
  | 'OFFICE COPY';

export interface InvoiceLineItem {
  id: string;
  date: string;
  description: string;
  kind: string;
  sacCode: string;
  amount: number;
  discountAmount: number;
  taxableValue: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  isPending?: boolean;
}

export interface InvoicePaymentRow {
  id: string;
  date: string;
  kind: 'PAYMENT' | 'REFUND';
  mode: string;
  reference: string | null;
  receivedBy: string;
  amount: number;
}

export interface TaxSlabRow {
  taxRate: number;
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  taxAmount: number;
}

export interface InvoicePropertyInfo {
  name: string;
  code: string;
  addressLines: string[];
  city: string;
  state: string | null;
  country: string;
  phone: string | null;
  website: string | null;
  gstn: string | null;
  currencyCode: string;
}

export interface InvoiceDocumentData {
  invoiceNumber: string;
  invoiceDate: string;
  documentKind: 'TAX INVOICE' | 'PROFORMA INVOICE';
  folioStatus: string;
  reservationStatus: string;
  payer: FolioPayer;
  bookingCode: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomNumbers: string[];
  roomCategories: string[];
  adults: number | null;
  children: number | null;
  bookingSource: string | null;
  mealPlan: string | null;
  ratePlan: string | null;
  billedToName: string;
  billedToGstin: string | null;
  billedToPhone: string | null;
  billedToEmail: string | null;
  billedToAddress: string | null;
  guestName: string;
  property: InvoicePropertyInfo;
  lines: InvoiceLineItem[];
  payments: InvoicePaymentRow[];
  grossTotal: number;
  discountTotal: number;
  taxableTotal: number;
  taxTotal: number;
  grandTotal: number;
  paidTotal: number;
  balance: number;
  isIndiaGst: boolean;
  taxSlabs: TaxSlabRow[];
}

const INDIA_RE = /^\s*(in|ind|india)\s*$/i;

export function isIndiaProperty(country?: string | null, currencyCode?: string | null): boolean {
  return Boolean((country && INDIA_RE.test(country)) || currencyCode?.toUpperCase() === 'INR');
}

export function sacCodeForLine(kind: string, description: string): string {
  const upperKind = kind.toUpperCase();
  if (upperKind === 'ROOM') return '996311';
  if (upperKind === 'POS') return '996331';
  const desc = description.toLowerCase();
  if (/\b(food|dining|restaurant|breakfast|lunch|dinner|minibar|mini bar|beverage|cafe|bar|room service|f&b)\b/.test(desc)) {
    return '996331';
  }
  if (/\b(laundry|dry clean|ironing|pressing)\b/.test(desc)) return '999712';
  if (/\b(spa|massage|wellness|salon)\b/.test(desc)) return '999723';
  if (/\b(cab|taxi|airport|transfer|pickup|drop|transport|parking)\b/.test(desc)) return '996411';
  if (upperKind === 'ADJUSTMENT') return '996311';
  return '996319';
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn.slice(0, 10)}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

export function formatInvoiceDate(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatInvoiceDateTime(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function groupTaxSlabs(lines: InvoiceLineItem[]): TaxSlabRow[] {
  const map = new Map<number, { taxableValue: number; taxAmount: number }>();
  for (const line of lines) {
    const rate = Number(line.taxRate.toFixed(2));
    const prev = map.get(rate) ?? { taxableValue: 0, taxAmount: 0 };
    prev.taxableValue += line.taxableValue;
    prev.taxAmount += line.taxAmount;
    map.set(rate, prev);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([taxRate, sums]) => {
      const halfRate = Number((taxRate / 2).toFixed(2));
      const cgstAmount = Number((sums.taxAmount / 2).toFixed(2));
      const sgstAmount = Number((sums.taxAmount - cgstAmount).toFixed(2));
      return {
        taxRate,
        taxableValue: Number(sums.taxableValue.toFixed(2)),
        cgstRate: halfRate,
        cgstAmount,
        sgstRate: halfRate,
        sgstAmount,
        taxAmount: Number(sums.taxAmount.toFixed(2)),
      };
    });
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n]!;
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t]!;
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (!h) return twoDigitWords(rem);
  return rem ? `${ONES[h]} Hundred ${twoDigitWords(rem)}` : `${ONES[h]} Hundred`;
}

function integerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const hundred = n % 1_000;
  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (hundred) parts.push(threeDigitWords(hundred));
  return parts.join(' ');
}

function integerToIntlWords(n: number): string {
  if (n === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  const parts: string[] = [];
  let rem = n;
  let idx = 0;
  while (rem > 0 && idx < scales.length) {
    const chunk = rem % 1000;
    if (chunk) {
      parts.unshift(scales[idx] ? `${threeDigitWords(chunk)} ${scales[idx]}` : threeDigitWords(chunk));
    }
    rem = Math.floor(rem / 1000);
    idx += 1;
  }
  return parts.join(' ');
}

export function amountInWords(amount: number, currencyCode = 'INR'): string {
  const code = currencyCode.toUpperCase();
  const abs = Math.abs(Number.isFinite(amount) ? amount : 0);
  const whole = Math.floor(abs);
  const fraction = Math.round((abs - whole) * 100);
  const isInr = code === 'INR';

  const majorUnit = isInr ? 'Rupees' : code === 'USD' ? 'Dollars' : code === 'EUR' ? 'Euros' : code === 'GBP' ? 'Pounds' : code;
  const minorUnit = isInr ? 'Paise' : code === 'GBP' ? 'Pence' : 'Cents';
  const wholeWords = isInr ? integerToIndianWords(whole) : integerToIntlWords(whole);
  const prefix = amount < 0 ? 'Minus ' : '';

  if (fraction > 0) {
    const fracWords = twoDigitWords(fraction);
    return `${prefix}${majorUnit} ${wholeWords} and ${fracWords} ${minorUnit} Only`;
  }
  return `${prefix}${majorUnit} ${wholeWords} Only`;
}

export function propertyInfoFromDetails(
  property: PropertyDetails | null | undefined,
  fallbackName: string,
  fallbackCurrency: string,
): InvoicePropertyInfo {
  const addressLines: string[] = [];
  if (property?.addressLine1) addressLines.push(property.addressLine1);
  if (property?.addressLine2) addressLines.push(property.addressLine2);
  const cityLine = [property?.city, property?.state, property?.postalCode].filter(Boolean).join(', ');
  if (cityLine) addressLines.push(cityLine);
  if (property?.country) addressLines.push(property.country);

  return {
    name: property?.name || fallbackName || 'Hotel Property',
    code: property?.code || 'PMS',
    addressLines,
    city: property?.city || '',
    state: property?.state || null,
    country: property?.country || (fallbackCurrency === 'INR' ? 'India' : ''),
    phone: [property?.primaryPhone, property?.secondaryPhone].filter(Boolean).join(' / ') || null,
    website: property?.website || null,
    gstn: property?.gstn || null,
    currencyCode: property?.defaultCurrency || fallbackCurrency || 'INR',
  };
}

function toInvoiceLine(charge: FolioCharge, id: string, isPending: boolean): InvoiceLineItem {
  const amount = Number(charge.amount) || 0;
  const discountAmount = Number(charge.discountAmount) || 0;
  const taxableValue = Number((amount - discountAmount).toFixed(2));
  const taxRate = Number(charge.taxRate) || 0;
  const taxAmount = Number(charge.taxAmount) || 0;
  const lineTotal = Number((taxableValue + taxAmount).toFixed(2));
  return {
    id,
    date: charge.date,
    description: charge.description,
    kind: charge.kind,
    sacCode: sacCodeForLine(charge.kind, charge.description),
    amount,
    discountAmount,
    taxableValue,
    taxRate,
    taxAmount,
    lineTotal,
    isPending,
  };
}

export function buildInvoiceFromServerFolio(
  folio: FolioDetail,
  property: PropertyDetails | null | undefined,
  fallbackPropertyName: string,
  fallbackCurrency: string,
): InvoiceDocumentData {
  const propInfo = propertyInfoFromDetails(property, fallbackPropertyName, fallbackCurrency);
  const postedLines = folio.lines.map((line) => toInvoiceLine(line, line.id, false));
  const pendingLines = folio.pending.map((charge, idx) => toInvoiceLine(charge, `pending-${idx}`, true));
  const lines = [...postedLines, ...pendingLines];

  const payments: InvoicePaymentRow[] = folio.payments.map((p: FolioPayment) => ({
    id: p.id,
    date: p.receivedAt,
    kind: p.kind,
    mode: p.mode,
    reference: p.reference,
    receivedBy: p.receivedBy,
    amount: Number(p.amount) || 0,
  }));

  const grossTotal = Number(lines.reduce((s, l) => s + l.amount, 0).toFixed(2));
  const discountTotal = Number(lines.reduce((s, l) => s + l.discountAmount, 0).toFixed(2));
  const taxableTotal = Number(lines.reduce((s, l) => s + l.taxableValue, 0).toFixed(2));
  const taxTotal = Number(lines.reduce((s, l) => s + l.taxAmount, 0).toFixed(2));
  const grandTotal = Number((Number(folio.postedTotal) + Number(folio.pendingTotal)).toFixed(2));
  const paidTotal = Number(Number(folio.paidTotal).toFixed(2));
  const balance = Number(Number(folio.balance).toFixed(2));

  const isTaxInvoice = folio.reservationStatus === 'CHECKED_OUT' || folio.status === 'SETTLED' || (folio.pending.length === 0 && folio.lines.length > 0);
  const payerSuffix = folio.payer === 'COMPANY' ? '-CO' : '';
  const cleanCode = (propInfo.code || 'INV').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const bookingNum = folio.bookingCode.replace(/^RSV-/i, '');
  const invoiceNumber = `${isTaxInvoice ? 'INV' : 'PRO'}-${cleanCode}-${bookingNum}${payerSuffix}`;

  const lastPostedDate = folio.lines.length > 0 ? folio.lines[folio.lines.length - 1]!.date : null;
  const invoiceDate = isTaxInvoice ? (lastPostedDate ?? folio.checkOut) : new Date().toISOString().slice(0, 10);

  return {
    invoiceNumber,
    invoiceDate,
    documentKind: isTaxInvoice ? 'TAX INVOICE' : 'PROFORMA INVOICE',
    folioStatus: folio.status,
    reservationStatus: folio.reservationStatus,
    payer: folio.payer,
    bookingCode: folio.bookingCode,
    checkIn: folio.checkIn,
    checkOut: folio.checkOut,
    nights: nightsBetween(folio.checkIn, folio.checkOut),
    roomNumbers: folio.roomNumbers,
    roomCategories: folio.roomCategories ?? [],
    adults: folio.adults ?? null,
    children: folio.children ?? null,
    bookingSource: folio.bookingSource ?? null,
    mealPlan: folio.mealPlan ?? null,
    ratePlan: folio.ratePlan ?? null,
    billedToName: folio.payer === 'COMPANY' ? (folio.companyName || 'Company') : folio.guestName,
    billedToGstin: folio.payer === 'COMPANY' ? (folio.companyGst ?? null) : null,
    billedToPhone: folio.guestPhone ?? null,
    billedToEmail: folio.guestEmail ?? null,
    billedToAddress: folio.guestAddress ?? null,
    guestName: folio.guestName,
    property: propInfo,
    lines,
    payments,
    grossTotal,
    discountTotal,
    taxableTotal,
    taxTotal,
    grandTotal,
    paidTotal,
    balance,
    isIndiaGst: isIndiaProperty(propInfo.country, propInfo.currencyCode),
    taxSlabs: groupTaxSlabs(lines),
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Generates a clean, self-contained A4 print document and triggers the browser print dialog
 * inside an isolated hidden iframe so modals, sidebars, scrollbars, and theme colors never bleed onto paper.
 */
export function printInvoiceDocument(
  doc: InvoiceDocumentData,
  options: { copyLabel: InvoiceCopyLabel; logoDataUrl?: string | null },
): void {
  const money = (value: number) => formatCurrency(value, doc.property.currencyCode);
  const e = escapeHtml;

  const linesHtml = doc.lines.length === 0
    ? `<tr><td colspan="9" class="empty">No charges recorded on this folio.</td></tr>`
    : doc.lines.map((line, index) => `
        <tr class="${line.isPending ? 'pending-row' : ''}">
          <td class="c">${index + 1}</td>
          <td class="nowrap">${e(formatInvoiceDate(line.date))}</td>
          <td>
            <div class="desc">${e(line.description)}</div>
            ${line.isPending ? '<div class="sub">Expected at check-out</div>' : ''}
          </td>
          <td class="c mono">${e(line.sacCode)}</td>
          <td class="r mono">${e(money(line.amount))}</td>
          <td class="r mono">${line.discountAmount > 0 ? `−${e(money(line.discountAmount))}` : '—'}</td>
          <td class="r mono">${e(money(line.taxableValue))}</td>
          <td class="r mono">${line.taxRate}%</td>
          <td class="r mono bold">${e(money(line.lineTotal))}</td>
        </tr>
      `).join('');

  const taxSlabsHtml = doc.taxSlabs.map((slab) =>
    doc.isIndiaGst
      ? `<tr>
           <td class="mono">${slab.taxRate}% GST</td>
           <td class="r mono">${e(money(slab.taxableValue))}</td>
           <td class="r mono">${slab.cgstRate}% · ${e(money(slab.cgstAmount))}</td>
           <td class="r mono">${slab.sgstRate}% · ${e(money(slab.sgstAmount))}</td>
           <td class="r mono bold">${e(money(slab.taxAmount))}</td>
         </tr>`
      : `<tr>
           <td class="mono">${slab.taxRate}% Tax</td>
           <td class="r mono">${e(money(slab.taxableValue))}</td>
           <td class="r mono bold">${e(money(slab.taxAmount))}</td>
         </tr>`,
  ).join('');

  const paymentsHtml = doc.payments.length === 0
    ? `<tr><td colspan="5" class="empty">No payments recorded yet.</td></tr>`
    : doc.payments.map((p) => `
        <tr>
          <td class="nowrap">${e(formatInvoiceDateTime(p.date))}</td>
          <td>${p.kind === 'REFUND' ? 'Refund' : 'Payment'} · ${e(p.mode)}</td>
          <td class="mono">${e(p.reference || '—')}</td>
          <td>${e(p.receivedBy || '—')}</td>
          <td class="r mono bold">${p.kind === 'REFUND' ? '−' : ''}${e(money(p.amount))}</td>
        </tr>
      `).join('');

  const balanceLabel = doc.balance < 0 ? 'Excess Paid / Credit' : doc.balance === 0 ? 'Balance Due (Settled)' : 'Balance Payable';
  const guestsLabel = doc.adults !== null
    ? `${doc.adults} Adult${doc.adults === 1 ? '' : 's'}${doc.children ? `, ${doc.children} Child${doc.children === 1 ? '' : 'ren'}` : ''}`
    : null;

  /* palette-allow */
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${e(doc.invoiceNumber)} - ${e(doc.property.name)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      color: #111827; /* palette-allow */
      background: #ffffff; /* palette-allow */
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet { width: 100%; max-width: 190mm; margin: 0 auto; }
    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid #111827; /* palette-allow */
    }
    .brand { display: flex; align-items: flex-start; gap: 12px; max-width: 60%; }
    .brand img { max-height: 52px; max-width: 110px; object-fit: contain; }
    .hotel-name { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; margin: 0; }
    .muted { color: #4b5563; /* palette-allow */ font-size: 10.5px; }
    .meta-right { text-align: right; }
    .doc-kind { font-size: 16px; font-weight: 800; letter-spacing: 0.04em; margin: 0; }
    .copy-pill {
      display: inline-block;
      margin-top: 3px;
      padding: 2px 8px;
      border: 1px solid #111827; /* palette-allow */
      border-radius: 3px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .inv-num { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; font-weight: 700; margin-top: 6px; }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 12px;
    }
    .box {
      border: 1px solid #d1d5db; /* palette-allow */
      border-radius: 4px;
      padding: 9px 11px;
    }
    .box-title {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #4b5563; /* palette-allow */
      margin: 0 0 4px 0;
    }
    .kv { display: flex; justify-content: space-between; gap: 8px; margin-top: 2px; }
    .kv span:first-child { color: #4b5563; /* palette-allow */ }
    .kv span:last-child { font-weight: 600; text-align: right; }
    h3.sec {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #374151; /* palette-allow */
      margin: 14px 0 5px 0;
    }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th {
      background: #f3f4f6; /* palette-allow */
      border-top: 1px solid #9ca3af; /* palette-allow */
      border-bottom: 1px solid #9ca3af; /* palette-allow */
      padding: 6px 6px;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      text-align: left;
    }
    td {
      border-bottom: 1px solid #e5e7eb; /* palette-allow */
      padding: 6px 6px;
      vertical-align: top;
    }
    .pending-row td { background: #fafafa; /* palette-allow */ }
    .desc { font-weight: 600; }
    .sub { font-size: 9.5px; color: #6b7280; /* palette-allow */ font-style: italic; }
    .c { text-align: center; }
    .r { text-align: right; }
    .nowrap { white-space: nowrap; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .empty { text-align: center; color: #6b7280; /* palette-allow */ padding: 10px; }
    .summary-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 14px;
      margin-top: 14px;
      break-inside: avoid;
    }
    .totals {
      border: 1px solid #d1d5db; /* palette-allow */
      border-radius: 4px;
      padding: 9px 11px;
    }
    .tot-row { display: flex; justify-content: space-between; gap: 10px; padding: 2.5px 0; }
    .tot-row.grand {
      border-top: 1.5px solid #111827; /* palette-allow */
      border-bottom: 1px solid #d1d5db; /* palette-allow */
      margin: 5px 0;
      padding: 6px 0;
      font-size: 13px;
      font-weight: 800;
    }
    .tot-row.balance {
      margin-top: 4px;
      padding-top: 5px;
      border-top: 1px dashed #9ca3af; /* palette-allow */
      font-size: 12px;
      font-weight: 800;
    }
    .words {
      margin-top: 10px;
      padding: 7px 10px;
      background: #f9fafb; /* palette-allow */
      border: 1px solid #e5e7eb; /* palette-allow */
      border-radius: 4px;
      font-size: 10.5px;
    }
    .footer-sign {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #d1d5db; /* palette-allow */
      break-inside: avoid;
    }
    .sig-line {
      margin-top: 34px;
      border-top: 1px solid #6b7280; /* palette-allow */
      padding-top: 4px;
      font-size: 10px;
      color: #374151; /* palette-allow */
    }
    .decl {
      margin-top: 14px;
      font-size: 9.5px;
      color: #4b5563; /* palette-allow */
      break-inside: avoid;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-bar">
      <div class="brand">
        ${options.logoDataUrl ? `<img src="${options.logoDataUrl}" alt="${e(doc.property.name)}" />` : ''}
        <div>
          <h1 class="hotel-name">${e(doc.property.name)}</h1>
          ${doc.property.addressLines.map((line) => `<div class="muted">${e(line)}</div>`).join('')}
          ${doc.property.phone ? `<div class="muted">Tel: ${e(doc.property.phone)}</div>` : ''}
          ${doc.property.website ? `<div class="muted">${e(doc.property.website)}</div>` : ''}
          ${doc.property.gstn ? `<div class="bold" style="margin-top:2px;">GSTIN: <span class="mono">${e(doc.property.gstn)}</span></div>` : ''}
        </div>
      </div>
      <div class="meta-right">
        <div class="doc-kind">${e(doc.documentKind)}</div>
        <div class="copy-pill">${e(options.copyLabel)}</div>
        <div class="inv-num">${e(doc.invoiceNumber)}</div>
        <div class="muted">Date: ${e(formatInvoiceDate(doc.invoiceDate))}</div>
        <div class="muted">Folio Status: <strong>${e(doc.folioStatus)}</strong></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="box">
        <div class="box-title">Billed To (${doc.payer === 'COMPANY' ? 'Company Account' : 'Guest'})</div>
        <div class="bold" style="font-size:12.5px;">${e(doc.billedToName)}</div>
        ${doc.payer === 'COMPANY' ? `<div class="muted">Guest / Occupant: <strong>${e(doc.guestName)}</strong></div>` : ''}
        ${doc.billedToGstin ? `<div class="muted">GSTIN: <span class="mono bold">${e(doc.billedToGstin)}</span></div>` : ''}
        ${doc.billedToAddress ? `<div class="muted">${e(doc.billedToAddress)}</div>` : ''}
        ${doc.billedToPhone ? `<div class="muted">Phone: ${e(doc.billedToPhone)}</div>` : ''}
        ${doc.billedToEmail ? `<div class="muted">Email: ${e(doc.billedToEmail)}</div>` : ''}
      </div>
      <div class="box">
        <div class="box-title">Stay &amp; Reservation Details</div>
        <div class="kv"><span>Booking Reference</span><span class="mono">${e(doc.bookingCode)}</span></div>
        <div class="kv"><span>Check-in / Check-out</span><span>${e(formatInvoiceDate(doc.checkIn))} – ${e(formatInvoiceDate(doc.checkOut))} (${doc.nights}N)</span></div>
        <div class="kv"><span>Room(s)</span><span>${e(doc.roomNumbers.join(', ') || 'Unassigned')}${doc.roomCategories.length ? ` · ${e(doc.roomCategories.join(', '))}` : ''}</span></div>
        ${guestsLabel ? `<div class="kv"><span>Guests</span><span>${e(guestsLabel)}</span></div>` : ''}
        ${doc.mealPlan || doc.ratePlan ? `<div class="kv"><span>Plan</span><span>${e([doc.ratePlan, doc.mealPlan].filter(Boolean).join(' · '))}</span></div>` : ''}
        ${doc.property.state || doc.property.country ? `<div class="kv"><span>Place of Supply</span><span>${e([doc.property.state, doc.property.country].filter(Boolean).join(', '))}</span></div>` : ''}
      </div>
    </div>

    <h3 class="sec">Itemized Charges</h3>
    <table>
      <thead>
        <tr>
          <th class="c" style="width:24px;">#</th>
          <th style="width:74px;">Date</th>
          <th>Particulars</th>
          <th class="c" style="width:58px;">SAC</th>
          <th class="r" style="width:76px;">Amount</th>
          <th class="r" style="width:66px;">Discount</th>
          <th class="r" style="width:76px;">Taxable</th>
          <th class="r" style="width:44px;">Tax</th>
          <th class="r" style="width:82px;">Total</th>
        </tr>
      </thead>
      <tbody>${linesHtml}</tbody>
    </table>

    <div class="summary-grid">
      <div>
        <h3 class="sec" style="margin-top:0;">${doc.isIndiaGst ? 'GST Summary' : 'Tax Breakdown'}</h3>
        <table>
          <thead>
            <tr>
              <th>Slab</th>
              <th class="r">Taxable</th>
              ${doc.isIndiaGst ? '<th class="r">CGST</th><th class="r">SGST</th>' : ''}
              <th class="r">Total Tax</th>
            </tr>
          </thead>
          <tbody>${taxSlabsHtml || `<tr><td colspan="${doc.isIndiaGst ? 5 : 3}" class="empty">No tax applied.</td></tr>`}</tbody>
        </table>
        <div class="words">
          <strong>Amount in Words:</strong> ${e(amountInWords(doc.grandTotal, doc.property.currencyCode))}
        </div>
      </div>

      <div class="totals">
        <div class="tot-row"><span>Gross Charges</span><span class="mono">${e(money(doc.grossTotal))}</span></div>
        ${doc.discountTotal > 0 ? `<div class="tot-row"><span>Less: Discount</span><span class="mono">−${e(money(doc.discountTotal))}</span></div>` : ''}
        <div class="tot-row"><span>Taxable Subtotal</span><span class="mono">${e(money(doc.taxableTotal))}</span></div>
        <div class="tot-row"><span>${doc.isIndiaGst ? 'Total GST (CGST + SGST)' : 'Total Taxes'}</span><span class="mono">${e(money(doc.taxTotal))}</span></div>
        <div class="tot-row grand"><span>Grand Total</span><span class="mono">${e(money(doc.grandTotal))}</span></div>
        <div class="tot-row"><span>Payments Received (Net)</span><span class="mono">${e(money(doc.paidTotal))}</span></div>
        <div class="tot-row balance"><span>${e(balanceLabel)}</span><span class="mono">${e(money(Math.abs(doc.balance)))}</span></div>
      </div>
    </div>

    <h3 class="sec">Payment &amp; Refund Ledger</h3>
    <table>
      <thead>
        <tr>
          <th style="width:125px;">Date &amp; Time</th>
          <th>Mode</th>
          <th>Reference</th>
          <th>Handled By</th>
          <th class="r" style="width:90px;">Amount</th>
        </tr>
      </thead>
      <tbody>${paymentsHtml}</tbody>
    </table>

    <div class="decl">
      <strong>Declaration:</strong> We declare that this invoice shows the actual price of the hospitality services described and that all particulars are true and correct.
      ${doc.documentKind === 'PROFORMA INVOICE' ? ' This is a proforma folio statement; final tax invoice is issued upon check-out.' : ''}
      ${doc.property.city ? ` All disputes are subject to ${e(doc.property.city)} jurisdiction.` : ''}
    </div>

    <div class="footer-sign">
      <div>
        <div class="sig-line">Guest / Company Representative Signature</div>
      </div>
      <div style="text-align:right;">
        <div class="bold" style="font-size:10.5px;">For ${e(doc.property.name)}</div>
        <div class="sig-line">Authorized Signatory</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      iframe.remove();
    }, 500);
  };

  const win = iframe.contentWindow;
  const iframeDoc = win?.document;
  if (!win || !iframeDoc) {
    iframe.remove();
    window.print();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  const triggerPrint = () => {
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    // Fallback cleanup if browser doesn't fire afterprint on iframe
    window.setTimeout(() => {
      if (document.body.contains(iframe)) iframe.remove();
    }, 60_000);
  };

  if (iframeDoc.readyState === 'complete') {
    window.setTimeout(triggerPrint, 60);
  } else {
    iframe.addEventListener('load', () => window.setTimeout(triggerPrint, 60), { once: true });
  }
}
