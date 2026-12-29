import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Modal } from '../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextField } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { formatCurrency } from '../shared/utils/currency';
import { posApi, type CashKind, type PosGuestRow } from '../shared/services/posApi';
import { todayIso } from '../shared/utils/date';
import { toast } from '../shared/utils/toast';
import { ApprovalDialog } from './PosApprovalDialog';
import { usePos } from './posContext';
import { DISCOUNT_LIMIT, billOf, placeOf, saleTotal, type Named, type PayMethod, type Payment, type PosTable, type Sale, type Shift } from './posData';
import { PosPage } from './PosPage';
import { useOnDay } from './useOnDay';
import { saleOf } from './usePosBilling';
import { EmptyNote, OpsEmpty } from '../shared/components/ui/ops';
import { useKept } from '../shared/navigation/address';

const METHODS: PayMethod[] = ['Cash', 'Card', 'UPI'];
const KINDS: { id: CashKind; label: string }[] = [
  { id: 'PAID_IN', label: 'Cash put in' },
  { id: 'PAID_OUT', label: 'Paid out' },
  { id: 'DROP', label: 'Dropped to safe' },
];

/** One outlet's drawer. What should be in it is shown only after it has been counted. */
/** A closed shift's cash goes into the Petty Cash book once; what stays in the drawer as float is not offered. */
function HandOver({ shift }: { shift: Shift }) {
  const { handover } = usePos();
  const takings = Math.max(0, Math.round(((shift.counted ?? 0) - shift.float) * 100) / 100);
  const [amount, setAmount] = useState(takings ? String(takings) : '');
  const when = `${shift.closedOn} ${shift.closedAt}`;

  if (shift.handover) {
    return (
      <p className="text-ink-secondary">
        {when}: {formatCurrency(shift.handover.amount)} handed to Petty Cash ({shift.handover.entry})
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={`${when}: cash to hand over, of ${formatCurrency(shift.counted ?? 0)} counted`}>
        <TextField type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Button variant="secondary" disabled={!(Number(amount) > 0) || Number(amount) > (shift.counted ?? 0)} onClick={() => void handover(shift.id, Number(amount))}>
        Hand over to Petty Cash
      </Button>
    </div>
  );
}

function ShiftPanel({ outlet }: { outlet: Named }) {
  const { can } = useAuth();
  const { openShifts, closedShifts, openShift, moveCash, closeShift } = usePos();
  const shift = openShifts.find((entry) => entry.outletId === outlet.id);
  const closed = closedShifts.filter((entry) => entry.outletId === outlet.id);
  const last = closed[0];
  // The last shift, and any older one whose cash is still to be handed over.
  const toShow = closed.filter((entry, index) => index === 0 || (!entry.handover && (entry.counted ?? 0) > 0));
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<CashKind>('PAID_OUT');
  const [moved, setMoved] = useState('');
  const [reason, setReason] = useState('');
  const ready = amount !== '' && Number(amount) >= 0;

  const line = (label: string, value: number, strong = false) => (
    <p className={`flex justify-between ${strong ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>
      <span>{label}</span>
      <span className="tnum">{formatCurrency(value)}</span>
    </p>
  );

  return (
    <div className="flex flex-col gap-2 border-t border-hairline pt-2 first:border-t-0 first:pt-0">
      <p className="font-semibold text-ink">{outlet.name}</p>
      {shift ? (
        <>
          <p className="text-ink">
            Open since {shift.openedAt} by {shift.openedBy}
          </p>
          {line('Opening float', shift.float)}
          {line('Cash sales', shift.sales.cash)}
          {line('Card and UPI sales', shift.sales.card + shift.sales.upi)}
          {line('Charged to rooms', shift.sales.room)}
          {shift.movements.map((entry) => (
            <div key={entry.id}>{line(`${KINDS.find((item) => item.id === entry.kind)?.label}: ${entry.reason}`, entry.amount)}</div>
          ))}
          <p className="text-ink-secondary">Expected cash is hidden until you have counted the drawer.</p>
        </>
      ) : (
        <>
          <p className="text-ink-secondary">No shift is open. Open one to take payment.</p>
          {last && (
            <>
              {line('Last shift: expected', last.expected ?? 0)}
              {line('Counted', last.counted ?? 0)}
              {line('Difference', (last.counted ?? 0) - (last.expected ?? 0), true)}
            </>
          )}
        </>
      )}
      {can('pos.shift') && (
        <>
          {shift && (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
              <Field label="Cash entry">
                <SelectField value={kind} onChange={(e) => setKind(e.target.value as CashKind)}>
                  {KINDS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Amount" className="col-span-2">
                <TextField type="number" min={0} value={moved} onChange={(e) => setMoved(e.target.value)} />
              </Field>
              <Field label="Reason" className="col-span-2">
                <TextField maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Button
                variant="secondary"
                disabled={!(Number(moved) > 0) || !reason.trim()}
                onClick={() =>
                  void moveCash(shift.id, kind, Number(moved), reason.trim()).then((done) => {
                    if (!done) return;
                    setMoved('');
                    setReason('');
                  })
                }
              >
                Record
              </Button>
            </div>
          )}
          {toShow.map((entry) => (
            <HandOver key={entry.id} shift={entry} />
          ))}
          <div className="flex items-end gap-2">
            <Field label={shift ? 'Cash counted' : 'Opening float'}>
              <TextField type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button
              variant={shift ? 'secondary' : 'primary'}
              className="flex-none"
              disabled={!ready}
              onClick={() =>
                void (shift ? closeShift(shift.id, Number(amount)) : openShift(outlet.id, Number(amount))).then((done) => {
                  if (done) setAmount('');
                })
              }
            >
              {shift ? 'Close shift' : 'Open shift'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function ShiftCard() {
  const { outlets } = usePos();
  return (
    <Card>
      <CardTitle title="Shift" />
      <div className="flex flex-col gap-2 text-label">
        {outlets.map((outlet) => (
          <ShiftPanel key={outlet.id} outlet={outlet} />
        ))}
      </div>
    </Card>
  );
}

function BillSheet({ table, onPaid }: { table: PosTable; onPaid: (sale: Sale) => void }) {
  const { can } = useAuth();
  const { openShifts, approvals, discount: saveDiscount, settle, inHouse } = usePos();
  const [guests, setGuests] = useState<PosGuestRow[] | null>(null);
  const [stayId, setStayId] = useState('');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [method, setMethod] = useState<PayMethod>(table.reservationId ? 'Room' : 'Cash');
  const [amount, setAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  /** A discount waiting for a manager's PIN. */
  const [asking, setAsking] = useState<number | null>(null);

  const bill = billOf(table.lines, table.discount);
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const due = Math.round((bill.total - paid) * 100) / 100;
  const typed = amount === '' ? due : Number(amount);
  const shift = openShifts.find((entry) => entry.outletId === table.outletId);
  const unsent = table.lines.some((line) => line.qty > line.sent);
  const pending = approvals.some((entry) => entry.status === 'waiting' && table.lines.some((line) => line.key === entry.lineId));

  const addPayment = () => {
    if (!(typed > 0) || typed > due + 0.001) return;
    setPayments((all) => [...all, { method, amount: typed }]);
    setAmount('');
  };

  // A room takes the whole bill, so it is offered only before any other payment.
  const toRoom = method === 'Room' && payments.length === 0;
  const chooseMethod = (next: PayMethod) => {
    setMethod(next);
    // A room order already knows whose room it is.
    if (next !== 'Room' || table.reservationId) return;
    setGuests(null);
    setStayId('');
    void inHouse().then(setGuests, (error: Error) => toast('Guests could not be loaded', { detail: error.message, tone: 'danger' }));
  };
  const chargeRoom = () => {
    if (table.reservationId) {
      setPayments([{ method: 'Room', amount: due, reservationId: table.reservationId, room: table.room }]);
      return;
    }
    const guest = guests?.find((entry) => entry.reservationId === stayId);
    if (!guest) return;
    setPayments([{ method: 'Room', amount: due, reservationId: guest.reservationId, room: `Room ${guest.rooms} · ${guest.guestName}` }]);
    setMethod('Cash');
    setAmount('');
  };

  // A changed total would leave the payments already entered wrong, so they start again.
  const applyDiscount = () => {
    const percent = Number(discount);
    if (!(Number.isInteger(percent) && percent >= 0 && percent <= 100)) return;
    if (percent > DISCOUNT_LIMIT && !can('pos.discount')) {
      setAsking(percent);
      return;
    }
    void saveDiscount(table.id, percent, reason.trim()).then((done) => {
      if (!done) return;
      setDiscount('');
      setReason('');
      setPayments([]);
    });
  };

  const row = (label: string, value: number, strong = false) => (
    <p className={`flex justify-between ${strong ? 'text-title font-semibold text-ink' : 'text-ink-secondary'}`}>
      <span>{label}</span>
      <span className="tnum">{formatCurrency(value)}</span>
    </p>
  );

  return (
    <Card>
      <CardTitle title={`Bill for ${placeOf(table)}`} />
      <ul className="divide-y divide-hairline text-label">
        {table.lines.map((line) => (
          <li key={line.key} className="flex justify-between py-2 text-ink">
            <span>
              {line.qty} × {line.name}
            </span>
            <span className="tnum">{formatCurrency(line.price * line.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex flex-col gap-1 border-t border-border pt-2 text-label">
        {row('Subtotal', bill.subtotal)}
        {table.discount > 0 && row(`Discount ${table.discount}%${table.discountReason ? ` (${table.discountReason})` : ''}`, -bill.discount)}
        {bill.taxes.filter((tax) => tax.tax > 0).map((tax) => (
          <div key={tax.rate}>{row(tax.label, tax.tax)}</div>
        ))}
        {row('Total', bill.total, true)}
      </div>

      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Field label="Discount %" hint={`Above ${DISCOUNT_LIMIT}% needs a manager`}>
          <TextField type="number" min={0} max={100} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </Field>
        <Field label="Reason">
          <TextField value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Button variant="secondary" disabled={discount === '' || (Number(discount) > 0 && !reason.trim())} onClick={applyDiscount}>
          Apply
        </Button>
      </div>

      <div className="mt-2 flex flex-col gap-2 border-t border-hairline pt-2 text-label">
        <p className="font-semibold text-ink">Payment (add more than one to split)</p>
        {payments.map((payment, index) => (
          <p key={index} className="flex items-center justify-between gap-2 text-ink">
            <span>{payment.room ?? payment.method}</span>
            <span className="flex items-center gap-2">
              <span className="tnum">{formatCurrency(payment.amount)}</span>
              <IconButton title="Remove this payment" aria-label="Remove this payment" onClick={() => setPayments((all) => all.filter((_, at) => at !== index))}>
                <Lucide.X size={16} />
              </IconButton>
            </span>
          </p>
        ))}
        {due > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <SelectField aria-label="Payment method" value={method} onChange={(e) => chooseMethod(e.target.value as PayMethod)}>
              {(payments.length === 0 ? [...METHODS, 'Room' as const] : METHODS).map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </SelectField>
            {toRoom && table.reservationId ? (
              <Button variant="secondary" onClick={chargeRoom}>
                Charge to {table.room}
              </Button>
            ) : toRoom ? (
              <>
                <SelectField aria-label="Guest to charge" value={stayId} onChange={(e) => setStayId(e.target.value)}>
                  <option value="">{guests === null ? 'Loading guests…' : guests.length ? 'Choose the guest' : 'No one is checked in'}</option>
                  {guests?.map((guest) => (
                    <option key={guest.reservationId} value={guest.reservationId}>
                      {`Room ${guest.rooms} · ${guest.guestName}${guest.billedTo === 'COMPANY' ? ' (company pays)' : ''}`}
                    </option>
                  ))}
                </SelectField>
                <Button variant="secondary" disabled={!stayId} onClick={chargeRoom}>
                  Charge to room
                </Button>
              </>
            ) : (
              <>
                <TextField type="number" min={0} aria-label="Amount" placeholder={String(due)} value={amount} onChange={(e) => setAmount(e.target.value)} />
                <Button variant="secondary" disabled={!(typed > 0) || typed > due + 0.001} onClick={addPayment}>
                  Add payment
                </Button>
              </>
            )}
          </div>
        )}
        {row('Still to pay', due)}
        <Button
          variant="primary"
          disabled={!can('pos.settle') || !shift || unsent || pending || due !== 0 || busy}
          onClick={() => {
            setBusy(true);
            void settle(table, payments).then((sale) => {
              setBusy(false);
              if (sale) onPaid(sale);
            });
          }}
          icon={<Lucide.Check size={16} />}
        >
          Settle the bill
        </Button>
        {!shift && <p className="text-ink-secondary">Open a shift for this outlet first.</p>}
        {unsent && <p className="text-ink-secondary">The order has items not yet sent to the kitchen.</p>}
        {pending && <p className="text-ink-secondary">Waiting for the manager&apos;s approval.</p>}
      </div>
      {asking !== null && (
        <ApprovalDialog
          title={`Give ${asking}% off`}
          own={false}
          initialReason={reason}
          onConfirm={async (why, approval) => {
            const done = await saveDiscount(table.id, asking, why, approval);
            if (done) {
              setDiscount('');
              setReason('');
              setPayments([]);
            }
            return done;
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </Card>
  );
}

/** A settled bill, to print or send. */
function Receipt({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const [phone, setPhone] = useState('');
  const bill = billOf(sale.items, sale.discount);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Bill ${sale.number}`}
      subtitle={sale.table.includes(' ') ? sale.table : `Table ${sale.table}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" onClick={() => window.print()}>
            Print
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1 py-2 text-label text-ink">
        {sale.items.map((item, index) => (
          <p key={index} className="flex justify-between">
            <span>
              {item.qty} × {item.name}
            </span>
            <span className="tnum">{formatCurrency(item.price * item.qty)}</span>
          </p>
        ))}
        {sale.discount > 0 && (
          <p className="flex justify-between border-t border-hairline pt-2">
            <span>Discount {sale.discount}%</span>
            <span className="tnum">{formatCurrency(-bill.discount)}</span>
          </p>
        )}
        <p className="flex justify-between border-t border-hairline pt-2">
          <span>Tax</span>
          <span className="tnum">{formatCurrency(bill.tax)}</span>
        </p>
        <p className="flex justify-between text-title font-semibold">
          <span>Total</span>
          <span className="tnum">{formatCurrency(bill.total)}</span>
        </p>
        {sale.payments.map((payment, index) => (
          <p key={index} className="flex justify-between">
            <span>{payment.room ? `Charged to ${payment.room}` : `Paid by ${payment.method}`}</span>
            <span className="tnum">{formatCurrency(payment.amount)}</span>
          </p>
        ))}
        <div className="mt-2 flex items-end gap-2">
          <Field label="Send to phone or email">
            <TextField value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Button variant="secondary" disabled={!phone.trim()} onClick={() => toast('Nothing was sent', { detail: 'Sending bills is not connected yet.', tone: 'info' })}>
            Send
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** The settled bills of a day, to print again or refund. */
function SettledBills({ onView }: { onView: (sale: Sale) => void }) {
  const { me, can } = useAuth();
  const { sales, refund } = usePos();
  const propertyId = me?.activePropertyId ?? '';
  /** Empty for today, so a screen left open moves on at midnight. */
  const [date, setDate] = useKept('billsOn', '');
  const [refunding, setRefunding] = useState<Sale | null>(null);
  const read = useCallback(async (day: string) => (day ? (await posApi.bills.list(propertyId, day)).map(saleOf) : []), [propertyId]);
  const earlier = useOnDay(date, sales, read);
  const shown = date ? earlier : sales;

  return (
    <Card>
      <CardTitle
        title="Settled bills"
        action={
          <TextField
            type="date"
            aria-label="Bills of"
            className="!w-40"
            value={date || todayIso()}
            max={todayIso()}
            onChange={(e) => setDate(e.target.value === todayIso() ? '' : e.target.value)}
          />
        }
      />
      {shown === undefined && <EmptyNote>Loading…</EmptyNote>}
      {shown?.length === 0 && <EmptyNote>{date ? 'No bill was settled on this day' : 'No bill is settled yet today'}</EmptyNote>}
      <ul className="pms-rows max-h-96 overflow-y-auto">
        {[...(shown ?? [])].reverse().map((sale) => (
          <li key={sale.id} className="flex flex-wrap items-center justify-between gap-2 text-label">
            <span className="flex-1 font-medium text-ink">
              {sale.number} · {sale.table}
            </span>
            <span className="tnum text-ink">{formatCurrency(saleTotal(sale))}</span>
            {/* A fixed width keeps the amounts in one column whether or not a bill can be refunded. */}
            <span className="flex min-w-48 items-center justify-end gap-2">
              <Button variant="secondary" onClick={() => onView(sale)}>
                View
              </Button>
              {sale.refunded ? (
                <Badge tone="neutral">
                  Refunded
                </Badge>
              ) : (
                can('pos.settle') &&
                saleTotal(sale) > 0 && (
                  <Button variant="secondary" onClick={() => setRefunding(sale)}>
                    Refund
                  </Button>
                )
              )}
            </span>
          </li>
        ))}
      </ul>
      {refunding && (
        <ApprovalDialog
          title={`Refund bill ${refunding.number} · ${formatCurrency(saleTotal(refunding))}`}
          own={can('pos.approve')}
          onConfirm={(why, approval) => refund(refunding.id, why, approval)}
          onClose={() => setRefunding(null)}
        />
      )}
    </Card>
  );
}

export function PosBillingPage({ focusId }: { focusId?: string }) {
  const { tables, takeaways } = usePos();
  const [tableId, setTableId] = useKept('table', focusId ?? '');
  const [receipt, setReceipt] = useState<Sale | null>(null);

  // Tables that asked for the bill come first.
  const open = [...tables, ...takeaways].filter((table) => table.lines.length > 0).sort((a, b) => Number(b.billAsked) - Number(a.billAsked));
  const table = open.find((entry) => entry.id === tableId);

  return (
    <PosPage title="Bills and shift" subtitle="Make the bill, take payment, and open or close your shift">
      <div className="pms-fill grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-5">
          <ShiftCard />
          <Card>
            <CardTitle title="Open tables" />
            {open.length === 0 ? (
              <OpsEmpty icon={Lucide.Armchair} title="Nothing to bill" hint="A table shows here once it has an order" />
            ) : (
              <ul className="flex flex-col gap-2">
                {open.map((entry) => (
                  <li key={entry.id}>
                    <Button variant="bare"
                      aria-pressed={entry.id === tableId}
                      onClick={() => setTableId(entry.id)}
                      className={`flex w-full items-center justify-between pms-choice ${entry.id === tableId ? 'is-on' : ''}`}
                    >
                      <span className="font-semibold text-ink">{placeOf(entry)}</span>
                      {entry.billAsked && <Badge tone="warning">Bill asked</Badge>}
                      <span className="tnum font-semibold text-ink">{formatCurrency(billOf(entry.lines, entry.discount).total)}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-2 lg:col-span-7">
          {table ? (
            <BillSheet key={table.id} table={table} onPaid={setReceipt} />
          ) : (
            <OpsEmpty icon={Lucide.ReceiptText} title="Pick a table" hint="Its bill opens here" />
          )}
          <SettledBills onView={setReceipt} />
        </div>
      </div>
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </PosPage>
  );
}
