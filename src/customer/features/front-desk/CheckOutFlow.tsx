import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Modal } from '../../../shared/components/ui/overlays';
import { Field } from '../../../shared/components/ui/controls';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { frontDeskApi } from '../../../shared/services/frontDeskApi';
import { newIdempotencyKey } from '../../../shared/services/nightAuditApi';
import { reservationApi, type EarlyLeave, type StaySteps } from '../../../shared/services/reservationApi';
import { stayApi, type Invoice } from '../../../shared/services/stayApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import type { StayBooking } from '../reservations/StayStepControls';
import { RefundField, StepNotice } from '../reservations/StayStepParts';
import { PAYMENT_METHODS, REFUND_LATER } from '../reservations/stayStep';
import { ChoiceCards, Line } from './DeskParts';
import { useDeskChange } from './deskHooks';
import { day, hotelClock, hotelToday, plural, roomText, rupees, stayText } from './deskText';
import { InvoiceList } from './StayPapers';
import { Steps } from './Steps';

const EARLY: Array<{ value: EarlyLeave; title: string }> = [
  { value: 'ONE_MORE', title: 'One more night' },
  { value: 'FULL', title: 'The full stay' },
  { value: 'USED', title: 'Only the nights used' },
];
type CheckOut = NonNullable<StaySteps['checkOut']>;

/** Check-out in three stages: the bill, the money, and the invoice. */
export function CheckOutFlow({ booking, onDone, onClose }: { booking: StayBooking; onDone: () => void; onClose: () => void }) {
  const id = booking.recordId;
  const loaded = useApiResource(async () => {
    const [row, steps] = await Promise.all([deskApi.get(id), reservationApi.steps(id)]);
    return { row, steps };
  }, [id]);
  const [left, setLeft] = useState<{ row: Booking; invoices: Invoice[] } | null>(null);
  // The screens behind re-read only when this closes: the button that opened it goes away once the guest has left.
  const leave = () => { onClose(); onDone(); };
  if (left) {
    return (
      <Modal open xl onClose={leave} title={`${booking.guest} is checked out`} subtitle={booking.code} footer={<Button variant="primary" type="button" onClick={leave}>Done</Button>}>
        <div className="flex flex-col gap-4">
          <Steps label="Check-out" names={['Check the bill', 'Settle', 'Finish']} at={2} reached={0} onGo={() => undefined} />
          <StepNotice tone="info" text={`Room ${roomText(left.row).main} is now dirty, and housekeeping has a cleaning job for it.`} />
          <InvoiceList invoices={left.invoices} bookingCode={booking.code} empty="Nothing was charged, so there is no invoice." />
        </div>
      </Modal>
    );
  }
  const info = loaded.data?.steps.checkOut;
  if (!loaded.data || !info) {
    return (
      <Modal open xl onClose={onClose} title={`Check out ${booking.guest}`} subtitle={booking.code}>
        {loaded.error || loaded.data ? <StepNotice tone="danger" text={loaded.error || 'This guest is not in house.'} /> : <PanelLoadState label="Reading the bill" lines={6} />}
      </Modal>
    );
  }
  return <Flow row={loaded.data.row} info={info} paid={loaded.data.steps.paid} refresh={loaded.refresh} onLeft={(invoices) => setLeft({ row: loaded.data!.row, invoices })} onClose={leave} />;
}

function Flow({ row, info, paid, refresh, onLeft, onClose }: { row: Booking; info: CheckOut; paid: string; refresh: () => void; onLeft: (invoices: Invoice[]) => void; onClose: () => void }) {
  const { can } = useAuth();
  const manager = can('stay.override');
  const [step, setStep] = useState(0);
  const [early, setEarly] = useState<EarlyLeave>('ONE_MORE');
  const [checked, setChecked] = useState(false);
  const [keys, setKeys] = useState(String(info.keysGiven ?? 0));
  const [company, setCompany] = useState(info.companyName ?? '');
  const [gst, setGst] = useState(info.companyGst ?? '');
  const [method, setMethod] = useState(PAYMENT_METHODS[2]!);
  const [reference, setReference] = useState('');
  const [refundBy, setRefundBy] = useState('UPI / QR');
  const [unpaid, setUnpaid] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [why, setWhy] = useState('');
  const [paymentKey] = useState(() => newIdempotencyKey('checkout'));
  const { busy, error, setError, run } = useDeskChange();

  const choice = info.early?.[early];
  const owed = Number(choice?.owed ?? info.owed);
  const short = !!info.early && early === 'USED' && info.early.USED.nights < info.early.ONE_MORE.nights;
  const taking = owed > 0 && !unpaid;
  const needsWhy = short || (owed > 0 && unpaid);
  const lines = info.bill?.lines ?? [];
  const missingKeys = Math.max(0, (info.keysGiven ?? 0) - Number(keys));
  const keysOk = /^\d{1,2}$/.test(keys.trim());
  const companyOk = (company.trim() === '') === (gst.trim() === '') && (gst.trim() === '' || /^[0-9A-Z]{15}$/i.test(gst.trim()));
  const ready = keysOk && (!taking || (can('payment.record') && (method === 'Cash' || reference.trim() !== ''))) && (!needsWhy || why.trim().length >= 3) && (!(owed > 0 && unpaid) || dueDate !== '');

  const next = () => run(async () => {
    if (company.trim() !== (info.companyName ?? '') || gst.trim().toUpperCase() !== (info.companyGst ?? '')) {
      await deskApi.change(row, { billing: { companyName: company.trim() || null, companyGst: gst.trim().toUpperCase() || null } });
      refresh();
    }
    setStep(1);
  });
  const leave = () => run(async () => {
    let took = false;
    try {
      if (taking) {
        // The key names the bill it pays, so pressing again never takes the same money twice.
        await deskApi.pay(row.id, { amount: owed, method, reference: reference.trim() || undefined, idempotencyKey: `${paymentKey}:${paid}:${owed.toFixed(2)}` });
        took = true;
      }
      await frontDeskApi.checkOut(row.id, undefined, {
        ...(info.early ? { earlyLeave: early } : {}),
        ...(needsWhy ? { overrideReason: why.trim() } : {}),
        ...(owed > 0 && unpaid ? { unpaidDueDate: dueDate } : {}),
        ...(owed < 0 && can('payment.refund') && refundBy !== REFUND_LATER ? { refund: { method: refundBy } } : {}),
        keysReturned: Number(keys), settleBill: true,
      });
    } catch (caught) {
      if (!took) throw caught;
      refresh();
      throw new Error(`The payment was saved, but the guest is not checked out. ${caught instanceof Error ? caught.message : ''}`, { cause: caught });
    }
    toast.success('Guest checked out', { detail: `${row.bookingCode} · ${row.guestName}` });
    onLeft(can('folio.read') ? await stayApi.invoices(row.id).catch(() => []) : []);
  });
  const go = (to: number) => { setError(''); setStep(to); };

  return (
    <Modal
      open xl onClose={busy ? () => undefined : onClose} title={`Check out ${row.guestName}`} subtitle={`${row.bookingCode} · Room ${roomText(row).main} · ${stayText(row)}`}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={step === 0 ? onClose : () => go(0)}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {step === 0 ? <Button variant="primary" type="button" disabled={busy || !checked || !keysOk || !companyOk || !!info.openOrders} onClick={() => void next()}>{busy ? 'Saving…' : 'Next: settle'}</Button>
            : <Button variant={owed > 0 && unpaid ? 'danger' : 'success'} type="button" icon={<Lucide.LogOut size={14} aria-hidden="true" />} disabled={busy || !ready} onClick={() => void leave()}>{busy ? 'Saving…' : taking ? 'Take payment and check out' : 'Check out'}</Button>}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Steps label="Check-out" names={['Check the bill', 'Settle', 'Finish']} at={step} reached={step} onGo={go} />
        {step === 0 ? (
          <>
            {info.overdueNights > 0 ? <StepNotice tone="warning" text={`The guest should have left ${info.overdueNights === 1 ? 'yesterday' : `${info.overdueNights} days ago`}. To charge the extra ${info.overdueNights === 1 ? 'night' : 'nights'}, extend the stay first.`} /> : null}
            {info.openOrders ? <StepNotice tone="danger" text="An order in the restaurant is still open on this room. Bill it or cancel it there first." /> : null}
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-body">
                <caption className="sr-only">The bill</caption>
                <thead className="text-label text-ink-secondary"><tr className="border-b border-divider">{['Date', 'What', 'Amount', 'GST', 'Total'].map((name, index) => <th key={name} scope="col" className={`px-3 py-2 font-semibold ${index > 1 ? 'text-right' : 'text-left'} ${index === 2 || index === 3 ? 'hidden sm:table-cell' : ''}`}>{name}</th>)}</tr></thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={index} className="border-b border-divider">
                      <td className="whitespace-nowrap px-3 py-2">{day(line.date)}</td><td className="px-3 py-2 text-ink">{line.description}</td>
                      <td className="tnum hidden px-3 py-2 text-right sm:table-cell">{rupees(line.amount)}</td><td className="tnum hidden px-3 py-2 text-right sm:table-cell">{rupees(line.tax)}</td><td className="tnum px-3 py-2 text-right font-semibold text-ink">{rupees(line.total)}</td>
                    </tr>
                  ))}
                  {(info.bill?.payments ?? []).map((payment, index) => (
                    <tr key={`p${index}`} className="border-b border-divider">
                      <td className="whitespace-nowrap px-3 py-2">{day(hotelClock(payment.at).slice(0, 10))}</td><td className="break-words px-3 py-2 text-ink">{Number(payment.amount) < 0 ? 'Paid back' : 'Paid'} by {payment.mode}{payment.reference ? ` · ${payment.reference}` : ''}</td><td colSpan={2} className="hidden sm:table-cell" />
                      <td className="tnum px-3 py-2 text-right font-semibold text-success-text">{Number(payment.amount) < 0 ? '' : '−'}{rupees(Math.abs(Number(payment.amount)))}</td>
                    </tr>
                  ))}
                  <tr><th scope="row" colSpan={2} className="px-3 py-2 text-left font-bold text-ink">{Number(info.owed) < 0 ? 'Paid ahead' : 'Left to pay'}{info.early ? ', if the whole stay is charged' : ''}</th><td colSpan={2} className="hidden sm:table-cell" /><td className="tnum px-3 py-2 text-right font-bold text-ink">{rupees(Math.abs(Number(info.owed)))}</td></tr>
                </tbody>
              </table>
            </div>
            {info.companyPays ? <StepNotice tone="info" text="The company has a bill of its own. It is not in this list." /> : null}
            {info.early ? (
              <ChoiceCards<EarlyLeave>
                legend="The guest leaves early. What is charged?" name="early-leave" value={early} onChange={setEarly}
                options={EARLY.map(({ value, title }) => ({ value, title, text: `${plural(info.early![value].nights, 'night')} in all, bill ${rupees(info.early![value].total)}`, disabled: value === 'USED' && !manager ? 'Only a manager can choose this' : undefined }))}
              />
            ) : null}
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
                <h3 className="text-title font-bold text-ink">Before the guest goes</h3>
                <label className="flex cursor-pointer items-center gap-2 text-body text-ink"><input type="checkbox" className="accent-[var(--color-primary)]" checked={checked} onChange={(event) => setChecked(event.target.checked)} />Minibar and room are checked</label>
                <Field label="Key cards returned" error={keysOk ? undefined : 'Enter a number.'} hint={info.keysGiven ? `${info.keysGiven} given at check-in${missingKeys > 0 ? `, ${missingKeys} missing` : ''}` : undefined}><TextField type="number" min={0} max={50} value={keys} onChange={(event) => setKeys(event.target.value)} /></Field>
              </section>
              <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
                <h3 className="text-title font-bold text-ink">Invoice to {company.trim() || row.guestName}</h3>
                <Field label="Company" hint="Leave empty for an invoice in the guest's name"><TextField maxLength={150} disabled={!can('reservation.update')} value={company} onChange={(event) => setCompany(event.target.value)} /></Field>
                <Field label="GST number of the company" error={companyOk ? undefined : 'Enter the company and its 15-character GST number, or neither.'}><TextField maxLength={15} disabled={!can('reservation.update')} value={gst} onChange={(event) => setGst(event.target.value.toUpperCase())} /></Field>
              </section>
            </div>
          </>
        ) : (
          <>
            <dl className="flex flex-col gap-2">
              {choice ? <Line label={`${EARLY.find((item) => item.value === early)!.title}: ${plural(choice.nights, 'night')}`}>{rupees(choice.total)}</Line> : null}
              <Line label="Paid before">{rupees(paid)}</Line>
              <div className="border-t border-divider pt-2"><Line label={owed < 0 ? 'Pay back to the guest' : 'To pay'} strong>{rupees(Math.abs(owed))}</Line></div>
            </dl>
            {taking && can('payment.record') ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Paid by"><SelectField value={method} onChange={(event) => setMethod(event.target.value)}>{PAYMENT_METHODS.map((item) => <option key={item}>{item}</option>)}</SelectField></Field>
                <Field label="Reference number" required={method !== 'Cash'} hint={method === 'Cash' ? 'Not needed for cash' : 'The number on the slip or in the app'}><TextField maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
              </div>
            ) : null}
            {taking && !can('payment.record') ? <StepNotice tone="warning" text="The bill must be paid first. Ask someone who may take payments." /> : null}
            {owed < 0 ? <RefundField value={refundBy} onChange={setRefundBy} /> : null}
            {owed > 0 ? (manager
              ? <label className="flex cursor-pointer items-center gap-2 text-body text-ink"><input type="checkbox" className="accent-[var(--color-primary)]" checked={unpaid} onChange={(event) => setUnpaid(event.target.checked)} />Let the guest leave without paying</label>
              : <p className="flex items-center gap-1.5 text-label text-ink-secondary"><Lucide.Lock size={13} aria-hidden="true" /> Only a manager can let a guest leave without paying.</p>) : null}
            {needsWhy ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {owed > 0 && unpaid ? <Field label="Promised for" required><TextField type="date" min={hotelToday()} value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></Field> : null}
                <Field label="Why is this allowed?" required><TextField maxLength={450} value={why} onChange={(event) => setWhy(event.target.value)} /></Field>
              </div>
            ) : null}
            <StepNotice tone="info" text="After the check-out the invoice gets its number, the room becomes dirty and a cleaning job is made." />
          </>
        )}
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}
