import { useState, type FormEvent } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { fieldClass, selectClass } from '../../../shared/components/ui/formStyles';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import type { SummaryItem } from '../../../shared/components/ui/SummaryStrip';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { propertyApi, type PropertyDetails } from '../../../shared/services/propertyApi';
import { serverFolioApi } from '../../../shared/services/serverFolioApi';
import type { FolioCharge, FolioSummary } from '../../../shared/services/serverFolioApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatCurrency } from '../../../shared/utils/currency';
import type { BadgeTone } from '../../../shared/utils/status';
import { toast } from '../../../shared/utils/toast';
import { stayApi } from '../../../shared/services/stayApi';
import { InvoiceList } from '../front-desk/StayPapers';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';
import { buildInvoiceFromServerFolio, combineNights, nightsText } from './invoiceUtils';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { FilterChips, OpsEmpty } from '../../../shared/components/ui/ops';
import { FilterToolbar } from '../../../shared/components/ui/FilterToolbar';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';
import { Field } from '../../../shared/components/ui/controls';
import { showDate, showDateTime } from '../../../shared/utils/date';
import { useKept } from '../../../shared/navigation/address';

const STAY: Record<string, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'On hold', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  CHECKED_IN: { label: 'In house', tone: 'info' },
  CHECKED_OUT: { label: 'Checked out', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  NO_SHOW: { label: 'No-show', tone: 'danger' },
};

const date = (iso: string) =>
  showDate(iso.slice(0, 10));
const stayOf = (status: string) => STAY[status] ?? { label: status, tone: 'neutral' as const };

/** Every booking's folio as the server holds it: its charges, payments and balance. */
export function ServerFolios({ propertyId }: { propertyId: string }) {
  const { me } = useAuth();
  const membership = me?.user.propertyMemberships.find((m) => m.propertyId === propertyId);
  const currency = membership?.property.currencyCode ?? 'INR';
  const propertyName = membership?.property.name ?? 'Hotel Property';
  const money = (value: string | number) => formatCurrency(Number(value), currency);
  const list = useApiResource(() => serverFolioApi.list(propertyId), [propertyId]);
  const unpaid = useApiResource(() => serverFolioApi.unpaid(propertyId), [propertyId]);
  const property = useApiResource(() => propertyApi.get(propertyId), [propertyId]);
  const [query, setQuery] = useKept('query', '');
  const [status, setStatus] = useKept('status', '');
  const [openId, setOpenId] = useKept<string | null>('open', null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);

  if (list.error && !list.data) {
    return (
      <Card>
        <p role="alert" className="text-label text-danger-text">Could not load folios: {list.error}</p>
        <Button variant="secondary" className="mt-2" onClick={list.refresh}>Try again</Button>
      </Card>
    );
  }
  if (!list.data) return <PageSkeleton />;

  const needle = query.trim().toLowerCase();
  const rows = list.data.filter(
    (folio) =>
      (!status || folio.reservationStatus === status) &&
      (!needle || [folio.bookingCode, folio.guestName, folio.companyName, ...folio.roomNumbers].some((v) => v?.toLowerCase().includes(needle))),
  );
  const total = (pick: (folio: FolioSummary) => number) => list.data!.reduce((sum, folio) => sum + pick(folio), 0);
  const items: SummaryItem[] = [
    { label: 'Folios', value: String(list.data.length), hint: 'One per booking and payer', tone: 'primary' },
    { label: 'Charges', value: money(total((f) => Number(f.postedTotal) + Number(f.pendingTotal))), hint: 'Posted and expected', tone: 'info' },
    { label: 'Received', value: money(total((f) => Number(f.paidTotal))), hint: 'Payments less refunds', tone: 'success' },
    { label: 'Due', value: money(total((f) => Math.max(0, Number(f.balance)))), hint: 'Still to be paid', tone: 'warning' },
  ];

  return (
    <div className="pms-page">
      <PageHeader
        title="Folios &amp; billing"
        subtitle="The bill of every booking. Open one to add charges, take payments and settle it"
        action={<Button variant="secondary" onClick={() => { list.refresh(); unpaid.refresh(); }} icon={<Lucide.RefreshCw size={16} />}>Refresh</Button>}
      />

      <SummaryStrip items={items} label="Folio totals" />

      {unpaid.data?.length ? (
        <Card>
          <CardTitle title="Left without paying" subtitle="Guests a manager let go with money still owed. A booking leaves this list once it is paid" />
          <ul className="pms-rows">
            {unpaid.data.map((stay) => {
              const folio = list.data?.find((item) => item.reservationId === stay.reservationId && item.payer !== 'COMPANY');
              return (
                <li key={stay.reservationId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-body font-medium text-ink">{stay.guestName} <span className="font-mono text-label font-normal text-ink-secondary">{stay.bookingCode}</span></p>
                    <p className="pms-helper text-ink-secondary">{stay.reason} · allowed by {stay.allowedBy}{stay.dueDate ? ` · promised for ${date(stay.dueDate)}` : ''}</p>
                  </div>
                  <span className="tnum text-body font-semibold text-warning-text">{money(stay.balance)}</span>
                  {folio ? <Button variant="secondary" onClick={() => setOpenId(folio.id)}>Open folio</Button> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <FilterToolbar ariaLabel="Search folios" onClear={() => { setQuery(''); setStatus(''); }} clearDisabled={!query && !status}>
        <TextField
          type="search"
          aria-label="Search folios"
          icon={<Lucide.Search size={16} aria-hidden="true" />} placeholder="Guest, company, booking or room"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="col-span-2 sm:w-72"
        />
        <div className="col-span-2 min-w-0">
          <FilterChips
            label="Stay status"
            value={status}
            onChange={setStatus}
            options={[{ id: '', label: 'All stays' }, ...Object.entries(STAY).map(([id, { label }]) => ({ id, label }))]}
          />
        </div>
      </FilterToolbar>

      <Card>
        {rows.length === 0 ? (
          <OpsEmpty icon={Lucide.ReceiptText} title={list.data.length === 0 ? 'No folios yet' : 'No folio matches'} hint={list.data.length === 0 ? 'A folio opens with each booking' : 'Try another name, booking or status'} />
        ) : (
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Booking</TableHeaderCell><TableHeaderCell>Guest / payer</TableHeaderCell><TableHeaderCell>Room</TableHeaderCell><TableHeaderCell>Stay</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Charges</TableHeaderCell><TableHeaderCell className="text-right">Received</TableHeaderCell><TableHeaderCell className="text-right">Balance</TableHeaderCell><TableHeaderCell />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((folio) => (
                  <TableRow key={folio.id}>
                    <TableCell className="font-medium">{folio.bookingCode}</TableCell>
                    <TableCell>
                      <span className="block font-medium text-ink">{folio.payer === 'COMPANY' ? folio.companyName ?? 'Company' : folio.guestName}</span>
                      {folio.payer === 'COMPANY' ? <span className="pms-helper block text-ink-secondary">Company · {folio.guestName}</span> : null}
                    </TableCell>
                    <TableCell>{folio.roomNumbers.join(', ') || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap">{date(folio.checkIn)} – {date(folio.checkOut)}</TableCell>
                    <TableCell><Badge tone={stayOf(folio.reservationStatus).tone}>{stayOf(folio.reservationStatus).label}</Badge></TableCell>
                    <TableCell className="tnum text-right">{money(Number(folio.postedTotal) + Number(folio.pendingTotal))}</TableCell>
                    <TableCell className="tnum text-right">{money(folio.paidTotal)}</TableCell>
                    <TableCell className="tnum text-right font-semibold">{money(folio.balance)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => setInvoiceId(folio.id)}
                          icon={<Lucide.Printer size={16} />}
                          aria-label={`Print invoice ${folio.bookingCode}`}
                        >
                          Invoice
                        </Button>
                        <Button variant="secondary" onClick={() => setOpenId(folio.id)} aria-label={`Open folio ${folio.bookingCode}`}>Open</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {openId ? (
        <FolioDrawer
          propertyId={propertyId}
          folioId={openId}
          property={property.data}
          propertyName={propertyName}
          currency={currency}
          money={money}
          onChanged={list.refresh}
          onClose={() => setOpenId(null)}
        />
      ) : null}

      {invoiceId ? (
        <ServerInvoicePreview
          propertyId={propertyId}
          folioId={invoiceId}
          property={property.data}
          propertyName={propertyName}
          currency={currency}
          onClose={() => setInvoiceId(null)}
        />
      ) : null}
    </div>
  );
}

function ServerInvoicePreview({
  propertyId,
  folioId,
  property,
  propertyName,
  currency,
  onClose,
}: {
  propertyId: string;
  folioId: string;
  property: PropertyDetails | null;
  propertyName: string;
  currency: string;
  onClose: () => void;
}) {
  const detail = useApiResource(() => serverFolioApi.get(propertyId, folioId), [propertyId, folioId]);
  const invoice = detail.data ? buildInvoiceFromServerFolio(detail.data, property, propertyName, currency) : null;
  return (
    <PrintableInvoiceModal
      open
      onClose={onClose}
      invoice={invoice}
      property={property}
      loading={detail.loading && !detail.data}
      error={detail.error}
    />
  );
}

function FolioDrawer({ propertyId, folioId, property, propertyName, currency, money, onChanged, onClose }: {
  propertyId: string;
  folioId: string;
  property: PropertyDetails | null;
  propertyName: string;
  currency: string;
  money: (value: string | number) => string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const detail = useApiResource(() => serverFolioApi.get(propertyId, folioId), [propertyId, folioId]);
  const folio = detail.data;
  const { can } = useAuth();
  const [form, setForm] = useState<Action | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const changed = () => {
    setForm(null);
    detail.refresh();
    onChanged();
  };
  const [issuing, setIssuing] = useState(false);
  /** The stay is over and something was posted that no invoice covers yet. */
  const uninvoiced = !!folio && ['CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].includes(folio.reservationStatus)
    && Number(folio.postedTotal) - folio.invoices.filter((invoice) => !invoice.cancelled).reduce((sum, invoice) => sum + Number(invoice.total), 0) > 0.004;
  const makeInvoice = async () => {
    setIssuing(true);
    try {
      const invoice = await stayApi.makeInvoice(folioId);
      toast.success('Invoice made', { detail: invoice.number });
      changed();
    } catch (cause) {
      toast.error('Could not make the invoice', { detail: cause instanceof Error ? cause.message : undefined });
    } finally {
      setIssuing(false);
    }
  };
  const open = folio?.status === 'OPEN';
  const actions: Array<{ action: Action; label: string; show: boolean }> = !folio ? [] : [
    { action: { kind: 'charge' }, label: 'Add charge', show: open && can('folio.update') },
    { action: { kind: 'payment' }, label: 'Take payment', show: open && can('payment.record') && Number(folio.balance) > 0 },
    { action: { kind: 'refund' }, label: 'Refund', show: open && can('payment.refund') && Number(folio.paidTotal) > 0 },
    { action: { kind: 'settle' }, label: 'Settle', show: open && can('folio.update') && folio.pending.length === 0 && Number(folio.balance) === 0 },
    { action: { kind: 'reopen' }, label: 'Reopen', show: folio.status === 'SETTLED' && can('folio.update') },
  ];

  return (
    <Drawer
      open
      onClose={onClose}
      title={folio ? `Folio · ${folio.bookingCode}` : 'Folio'}
      subtitle={folio ? `${folio.payer === 'COMPANY' ? folio.companyName ?? 'Company' : folio.guestName} · ${stayOf(folio.reservationStatus).label}${folio.status === 'SETTLED' ? ' · Settled' : ''}` : undefined}
    >
      {detail.error ? <p role="alert" className="text-label text-danger-text">Could not load this folio: {detail.error}</p> : null}
      {!folio && !detail.error ? <p className="text-label text-ink-secondary">Loading…</p> : null}
      {folio ? (
        <div className="flex flex-col gap-2 text-label">
          {form ? (
            <ActionForm
              key={`${form.kind}-${form.lineId ?? ''}`}
              action={form}
              propertyId={propertyId}
              folioId={folioId}
              balance={Number(folio.balance)}
              money={money}
              onDone={changed}
              onCancel={() => setForm(null)}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {actions.filter((a) => a.show).map((a) => (
                <Button key={a.label} variant={a.action.kind === 'payment' ? 'primary' : 'secondary'} onClick={() => setForm(a.action)}>{a.label}</Button>
              ))}
              {can('invoice.issue') && uninvoiced ? <Button variant="secondary" type="button" disabled={issuing} onClick={() => void makeInvoice()}>{issuing ? 'Making…' : 'Make invoice'}</Button> : null}
              <Button variant="secondary" icon={<Lucide.Printer size={16} />} onClick={() => setInvoiceOpen(true)}>
                Print the bill
              </Button>
            </div>
          )}
          <Charges
            title="Posted charges"
            charges={folio.lines}
            money={money}
            empty="Nothing posted yet. The stay's charges are posted at check-out."
            onReverse={open && can('folio.update') ? (lineId) => setForm({ kind: 'reverse', lineId }) : undefined}
          />
          {folio.pending.length > 0 ? <Charges title="Expected at check-out" charges={folio.pending} money={money} empty="" /> : null}

          <section>
            <h3 className="mb-1 text-body font-semibold text-ink">Payments</h3>
            {folio.payments.length === 0 ? <p className="text-ink-secondary">No payments on this folio.</p> : (
              <ul className="pms-rows">
                {folio.payments.map((payment) => (
                  <li key={payment.id} className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{payment.kind === 'REFUND' ? 'Refund' : 'Payment'} · {payment.mode}</span>
                      <span className="block text-ink-secondary">
                        {showDateTime(payment.receivedAt)}
                        {payment.reference ? ` · ${payment.reference}` : ''} · {payment.receivedBy}
                      </span>
                    </span>
                    <span className="flex-none font-mono font-semibold text-ink">{payment.kind === 'REFUND' ? '−' : ''}{money(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {folio.invoices.length > 0 ? (
            <section>
              <h3 className="mb-1 text-body font-semibold text-ink">Invoices</h3>
              <InvoiceList invoices={folio.invoices} bookingCode={folio.bookingCode} empty="" />
            </section>
          ) : null}

          <dl className="space-y-1 border-t border-border pt-2 font-mono">
            <Total label="Charges" value={money(Number(folio.postedTotal) + Number(folio.pendingTotal))} />
            <Total label="Received" value={money(folio.paidTotal)} />
            <Total label={Number(folio.balance) < 0 ? 'Paid ahead' : 'Balance due'} value={money(Math.abs(Number(folio.balance)))} strong />
          </dl>
        </div>
      ) : null}
      {folio && invoiceOpen ? (
        <PrintableInvoiceModal
          open
          onClose={() => setInvoiceOpen(false)}
          invoice={buildInvoiceFromServerFolio(folio, property, propertyName, currency)}
          property={property}
        />
      ) : null}
    </Drawer>
  );
}

function Charges({ title, charges, money, empty, onReverse }: {
  title: string;
  charges: Array<FolioCharge & { id?: string; reversible?: boolean }>;
  money: (value: string) => string;
  empty: string;
  onReverse?: (lineId: string) => void;
}) {
  return (
    <section>
      <h3 className="mb-1 text-body font-semibold text-ink">{title}</h3>
      {charges.length === 0 ? <p className="text-ink-secondary">{empty}</p> : (
        <ul className="pms-rows">
          {combineNights(charges).map((charge, index) => (
            <li key={index} className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block font-medium text-ink">{charge.description}</span>
                <span className="block text-ink-secondary">
                  {date(charge.date)} · {charge.nights ? nightsText(charge.nights, (value) => money(String(value))) : money(charge.amount)}
                  {Number(charge.discountAmount) > 0 ? ` − ${money(charge.discountAmount)} discount` : ''} + {money(charge.taxAmount)} tax ({charge.taxRate}%)
                </span>
                {onReverse && charge.reversible && charge.id ? (
                  <Button variant="secondary" className="ml-2 !text-danger-text" onClick={() => onReverse(charge.id!)}>Reverse</Button>
                ) : null}
              </span>
              <span className="flex-none font-mono font-semibold text-ink">
                {money(String(Number(charge.amount) - Number(charge.discountAmount) + Number(charge.taxAmount)))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Total({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>
      <dt className="font-sans">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

type Action = { kind: 'charge' | 'payment' | 'refund' | 'settle' | 'reopen' | 'reverse'; lineId?: string };

const TITLES: Record<Action['kind'], string> = {
  charge: 'Add a charge', payment: 'Take a payment', refund: 'Refund', settle: 'Settle this folio',
  reopen: 'Reopen this folio', reverse: 'Reverse this charge',
};
const METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer'];

/** The one form under the buttons. The server checks every rule; what it refuses is shown here. */
function ActionForm({ action, propertyId, folioId, balance, money, onDone, onCancel }: {
  action: Action;
  propertyId: string;
  folioId: string;
  balance: number;
  money: (value: number) => string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { kind } = action;
  // One key for the life of the form, so pressing Save twice records it once.
  const [key] = useState(() => newIdempotencyKey('folio'));
  const [amount, setAmount] = useState(kind === 'payment' && balance > 0 ? balance.toFixed(2) : '');
  const [text, setText] = useState('');
  const [method, setMethod] = useState(METHODS[0]!);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const hasAmount = kind === 'charge' || kind === 'payment' || kind === 'refund';
  const textLabel = { charge: 'What is it for?', payment: 'Reference', refund: 'Reason', reverse: 'Reason', reopen: 'Reason', settle: '' }[kind];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (kind === 'charge') await serverFolioApi.charge(propertyId, folioId, { description: text, amount: Number(amount), idempotencyKey: key });
      else if (kind === 'payment' || kind === 'refund') {
        await serverFolioApi.money(propertyId, folioId, `${kind}s`, { amount: Number(amount), method, reference: text, idempotencyKey: key });
      } else if (kind === 'reverse') await serverFolioApi.reverse(propertyId, folioId, action.lineId!, text);
      else if (kind === 'reopen') await serverFolioApi.reopen(propertyId, folioId, text);
      else await serverFolioApi.settle(propertyId, folioId);
      toast.success('Saved', { detail: TITLES[kind] });
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save.');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="pms-panel flex flex-col gap-2">
      <h3 className="text-body font-semibold text-ink">{TITLES[kind]}</h3>
      {hasAmount ? (
        <Field label={`${kind === 'charge' ? 'Amount before tax' : 'Amount'}`}>
          <TextField className={`${fieldClass} px-2`} type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      ) : null}
      {kind === 'payment' || kind === 'refund' ? (
        <Field label={`${kind === 'refund' ? 'Returned by' : 'Paid by'}`}>
          <SelectField className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </SelectField>
        </Field>
      ) : null}
      {textLabel ? (
        <Field label={`${textLabel}`}>
          <TextField className={`${fieldClass} px-2`} maxLength={100} required={kind !== 'payment'} minLength={kind === 'payment' || kind === 'charge' ? undefined : 3} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      ) : <p className="text-ink-secondary">The balance is {money(balance)}. A settled folio takes no more charges or money until it is reopened.</p>}
      {error ? <p role="alert" className="text-danger-text">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </form>
  );
}
