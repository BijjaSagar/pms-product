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
  /** Set on a room's line: how many nights it covers, such as "2 nights × ₹5,000.00". */
  stay?: string;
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
  if (cityLine || property?.country) addressLines.push([cityLine, property?.country].filter(Boolean).join(', '));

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

/**
 * The folio keeps a room charge per night; a bill shows a room once for the whole stay.
 * Nights taxed at another rate stay apart, because the tax summary needs them.
 */
export function combineNights<T extends FolioCharge>(charges: T[]): Array<T & { nights?: T[] }> {
  const rows: Array<T & { nights?: T[] }> = [];
  for (const charge of charges) {
    if (charge.kind !== 'ROOM') {
      rows.push(charge);
      continue;
    }
    // The same night twice is another room of the same name (rooms not assigned yet), not a longer stay.
    const row = rows.find((other) => other.nights && other.description === charge.description && other.taxRate === charge.taxRate && other.nights.every((night) => night.date !== charge.date));
    if (row?.nights) row.nights.push(charge);
    else rows.push({ ...charge, nights: [charge] });
  }
  return rows.map((row) => {
    if (!row.nights) return row;
    const sum = (key: 'amount' | 'discountAmount' | 'taxAmount') => row.nights!.reduce((total, night) => total + Number(night[key]), 0).toFixed(2);
    return { ...row, amount: sum('amount'), discountAmount: sum('discountAmount'), taxAmount: sum('taxAmount') };
  });
}

/** "2 nights × ₹5,000.00", or only the nights when they are not all at one rate. */
export function nightsText(nights: FolioCharge[], money: (value: number) => string): string {
  const rate = Number(nights[0]!.amount);
  const count = `${nights.length} ${nights.length === 1 ? 'night' : 'nights'}`;
  return nights.every((night) => Number(night.amount) === rate) ? `${count} × ${money(rate)}` : count;
}

function toInvoiceLine(charge: FolioCharge & { nights?: FolioCharge[] }, id: string, isPending: boolean, currencyCode: string): InvoiceLineItem {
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
    stay: charge.nights && nightsText(charge.nights, (value) => formatCurrency(value, currencyCode)),
  };
}

export function buildInvoiceFromServerFolio(
  folio: FolioDetail,
  property: PropertyDetails | null | undefined,
  fallbackPropertyName: string,
  fallbackCurrency: string,
): InvoiceDocumentData {
  const propInfo = propertyInfoFromDetails(property, fallbackPropertyName, fallbackCurrency);
  const postedLines = combineNights(folio.lines).map((line) => toInvoiceLine(line, line.id, false, propInfo.currencyCode));
  const pendingLines = combineNights(folio.pending).map((charge, idx) => toInvoiceLine(charge, `pending-${idx}`, true, propInfo.currencyCode));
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

  // Only an issued invoice has a number. What is on the folio beyond that is a statement of the bill.
  const issued = folio.invoices.filter((invoice) => !invoice.cancelled);
  const invoice = issued.length === 1 && folio.pending.length === 0 && Number(issued[0]!.total) === Number(folio.postedTotal) ? issued[0]! : null;
  const isTaxInvoice = invoice !== null;
  const payerSuffix = folio.payer === 'COMPANY' ? '-CO' : '';
  const cleanCode = (propInfo.code || 'INV').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  const bookingNum = folio.bookingCode.replace(/^RSV-/i, '');
  const invoiceNumber = invoice?.number ?? `PRO-${cleanCode}-${bookingNum}${payerSuffix}`;

  const invoiceDate = invoice?.issuedAt ?? new Date().toISOString().slice(0, 10);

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
    // Two prints with one number must name the same payer, so an issued invoice decides.
    billedToName: invoice?.billTo.name ?? (folio.payer === 'COMPANY' ? (folio.companyName || 'Company') : folio.guestName),
    billedToGstin: invoice ? invoice.billTo.gst : folio.payer === 'COMPANY' ? (folio.companyGst ?? null) : null,
    billedToPhone: folio.guestPhone ?? null,
    billedToEmail: folio.guestEmail ?? null,
    billedToAddress: invoice ? invoice.billTo.address : (folio.guestAddress ?? null),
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
