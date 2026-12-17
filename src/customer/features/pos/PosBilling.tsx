import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { formatCurrency } from '../../../shared/utils/currency';
import { toast } from '../../../shared/utils/toast';
import { Empty } from '../dashboard/dashboardParts';
import { usePos } from './posContext';
import { DISCOUNT_LIMIT, billOf, saleTotal, type PayMethod, type Payment, type PosTable, type Sale } from './posData';
import { expectedCash } from './posMath';
import { PosPage } from './PosPage';

const METHODS: PayMethod[] = ['Cash', 'Card', 'UPI', 'Room'];
const methodLabel = (method: PayMethod) => (method === 'Room' ? 'Charge to room' : method);

function ShiftCard() {
  const { me, can } = useAuth();
  const { shift, sales, openShift, closeShift } = usePos();
  const [amount, setAmount] = useState('');
  const value = Number(amount);
  const ready = amount !== '' && value >= 0;

  return (
    <Card>
      <CardTitle title="Shift" icon={Lucide.Clock} />
      <div className="mt-3 flex flex-col gap-2 text-label">
        {shift ? (
          <>
            <p className="text-ink">
              Open since {shift.openedAt} by {shift.openedBy}
            </p>
            <p className="flex justify-between text-ink-secondary">
              <span>Opening float</span>
              <span className="tnum">{formatCurrency(shift.float)}</span>
            </p>
            <p className="flex justify-between font-bold text-ink">
              <span>Cash expected in drawer</span>
              <span className="tnum">{formatCurrency(expectedCash(shift, sales))}</span>
            </p>
          </>
        ) : (
          <p className="text-ink-secondary">No shift is open. Open one to take payment.</p>
        )}
        {can('pos.shift') && (
          <div className="flex items-end gap-2">
            <Field label={shift ? 'Cash counted' : 'Opening float'}>
              <TextField type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Button
              variant={shift ? 'secondary' : 'primary'}
              disabled={!ready}
              onClick={() => {
                if (shift) closeShift(value);
                else openShift(value, me?.user.fullName ?? 'Staff');
                setAmount('');
              }}
            >
              {shift ? 'Close shift' : 'Open shift'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function BillSheet({ table, onPaid }: { table: PosTable; onPaid: (sale: Sale) => void }) {
  const { me, can } = useAuth();
  const { shift, approvals, changeTable, settle, request } = usePos();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [method, setMethod] = useState<PayMethod>('Cash');
  const [amount, setAmount] = useState('');
  const [room, setRoom] = useState('');
  const [discount, setDiscount] = useState('');

  const bill = billOf(table.lines, table.discount);
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const due = Math.round((bill.total - paid) * 100) / 100;
  const typed = amount === '' ? due : Number(amount);
  const unsent = table.lines.some((line) => line.qty > line.sent);
  const pending = approvals.some((entry) => entry.status === 'waiting' && (entry.kind === 'void' || entry.kind === 'discount') && entry.tableId === table.id);

  const addPayment = () => {
    if (!(typed > 0) || typed > due + 0.001) return;
    if (method === 'Room' && !room.trim()) return;
    setPayments((all) => [...all, { method, amount: typed, ...(method === 'Room' ? { room: room.trim() } : {}) }]);
    setAmount('');
  };

  // A changed total would leave the payments already entered wrong, so they start again.
  const applyDiscount = () => {
    const percent = Number(discount);
    if (!(percent >= 0 && percent <= 100)) return;
    setDiscount('');
    if (percent <= DISCOUNT_LIMIT || can('pos.discount')) {
      changeTable({ ...table, discount: percent });
      setPayments([]);
    } else {
      request({ kind: 'discount', tableId: table.id, percent }, `${percent}% off table ${table.name}`, me?.user.fullName ?? 'Staff');
    }
  };

  const row = (label: string, value: number, strong = false) => (
    <p className={`flex justify-between ${strong ? 'text-title font-bold text-ink' : 'text-ink-secondary'}`}>
      <span>{label}</span>
      <span className="tnum">{formatCurrency(value)}</span>
    </p>
  );

  return (
    <Card>
      <CardTitle title={`Bill for ${table.name}`} icon={Lucide.ReceiptText} />
      <ul className="mt-3 divide-y divide-divider text-label">
        {table.lines.map((line) => (
          <li key={line.key} className="flex justify-between py-1.5 text-ink">
            <span>
              {line.qty} × {line.name}
            </span>
            <span className="tnum">{formatCurrency(line.price * line.qty)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-col gap-1 border-t border-border pt-2 text-label">
        {row('Subtotal', bill.subtotal)}
        {table.discount > 0 && row(`Discount ${table.discount}%`, -bill.discount)}
        {bill.taxes.filter((tax) => tax.tax > 0).map((tax) => (
          <div key={tax.id}>{row(tax.label, tax.tax)}</div>
        ))}
        {row('Total', bill.total, true)}
      </div>

      <div className="mt-3 flex items-end gap-2">
        <Field label="Discount %" hint={`Above ${DISCOUNT_LIMIT}% needs a manager`}>
          <TextField type="number" min={0} max={100} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </Field>
        <Button variant="secondary" disabled={discount === '' || pending} onClick={applyDiscount}>
          Apply
        </Button>
      </div>

      <div className="mt-3 flex flex-col gap-2 border-t border-divider pt-3 text-label">
        <p className="font-bold text-ink">Payment (add more than one to split)</p>
        {payments.map((payment, index) => (
          <p key={index} className="flex items-center justify-between gap-2 text-ink">
            <span>
              {methodLabel(payment.method)}
              {payment.room ? ` ${payment.room}` : ''}
            </span>
            <span className="flex items-center gap-2">
              <span className="tnum">{formatCurrency(payment.amount)}</span>
              <IconButton title="Remove this payment" aria-label="Remove this payment" onClick={() => setPayments((all) => all.filter((_, at) => at !== index))}>
                <Lucide.X size={14} />
              </IconButton>
            </span>
          </p>
        ))}
        {due > 0 && (
          <div className="flex flex-wrap items-end gap-2">
            <SelectField aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
              {METHODS.map((entry) => (
                <option key={entry} value={entry}>
                  {methodLabel(entry)}
                </option>
              ))}
            </SelectField>
            <TextField type="number" min={0} aria-label="Amount" placeholder={String(due)} value={amount} onChange={(e) => setAmount(e.target.value)} />
            {method === 'Room' && <TextField aria-label="Room number" placeholder="Room no." value={room} maxLength={10} onChange={(e) => setRoom(e.target.value)} />}
            <Button variant="secondary" disabled={!(typed > 0) || typed > due + 0.001 || (method === 'Room' && !room.trim())} onClick={addPayment}>
              Add payment
            </Button>
          </div>
        )}
        {row('Still to pay', due)}
        <Button
          variant="primary"
          disabled={!shift || unsent || pending || due !== 0}
          onClick={() => onPaid(settle(table, payments))}
          icon={<Lucide.Check size={14} />}
        >
          Settle the bill
        </Button>
        {!shift && <p className="text-ink-secondary">Open a shift first.</p>}
        {unsent && <p className="text-ink-secondary">The order has items not yet sent to the kitchen.</p>}
        {pending && <p className="text-ink-secondary">Waiting for the manager&apos;s approval.</p>}
      </div>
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
      title={`Bill #${sale.number}`}
      subtitle={`Table ${sale.table}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" icon={<Lucide.Printer size={14} />} onClick={() => window.print()}>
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
          <p className="flex justify-between border-t border-divider pt-2">
            <span>Discount {sale.discount}%</span>
            <span className="tnum">{formatCurrency(-bill.discount)}</span>
          </p>
        )}
        <p className="flex justify-between border-t border-divider pt-2">
          <span>Tax</span>
          <span className="tnum">{formatCurrency(bill.tax)}</span>
        </p>
        <p className="flex justify-between text-title font-bold">
          <span>Total</span>
          <span className="tnum">{formatCurrency(bill.total)}</span>
        </p>
        <div className="mt-3 flex items-end gap-2">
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

export function PosBillingPage({ focusId }: { focusId?: string }) {
  const { me, can } = useAuth();
  const { tables, sales, approvals, refund, request } = usePos();
  const [tableId, setTableId] = useState(focusId ?? '');
  const [receipt, setReceipt] = useState<Sale | null>(null);

  // Tables that asked for the bill come first.
  const open = tables.filter((table) => table.lines.length > 0).sort((a, b) => Number(b.billAsked) - Number(a.billAsked));
  const table = open.find((entry) => entry.id === tableId);

  const askRefund = (sale: Sale) => {
    if (can('pos.approve')) refund(sale.id);
    else request({ kind: 'refund', saleId: sale.id }, `Refund bill #${sale.number} (${formatCurrency(saleTotal(sale))})`, me?.user.fullName ?? 'Staff');
  };

  return (
    <PosPage icon={Lucide.ReceiptIndianRupee} title="Billing & Shift" subtitle="Make the bill, take payment, charge a room, and open or close your shift">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <ShiftCard />
          <Card>
            <CardTitle title="Open tables" icon={Lucide.Armchair} />
            {open.length === 0 ? (
              <div className="mt-3">
                <Empty icon={Lucide.Armchair} title="Nothing to bill" hint="A table shows here once it has an order." />
              </div>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {open.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      aria-pressed={entry.id === tableId}
                      onClick={() => setTableId(entry.id)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-3 text-label ${entry.id === tableId ? 'border-primary bg-primary/10' : 'border-border bg-surface'}`}
                    >
                      <span className="font-bold text-ink">{entry.name}</span>
                      {entry.billAsked && <Badge size="sm" tone="warning">Bill asked</Badge>}
                      <span className="tnum font-bold text-ink">{formatCurrency(billOf(entry.lines, entry.discount).total)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-4 lg:col-span-7">
          {table ? (
            <BillSheet key={table.id} table={table} onPaid={setReceipt} />
          ) : (
            <Empty icon={Lucide.ReceiptText} title="Pick a table" hint="Its bill opens here." />
          )}
          <Card>
            <CardTitle title="Settled bills" icon={Lucide.History} />
            <ul className="mt-3 divide-y divide-divider">
              {[...sales].reverse().slice(0, 8).map((sale) => {
                const waiting = approvals.some((entry) => entry.status === 'waiting' && entry.kind === 'refund' && entry.saleId === sale.id);
                return (
                  <li key={sale.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-label">
                    <span className="font-semibold text-ink">
                      #{sale.number} · {sale.table}
                    </span>
                    <span className="tnum text-ink">{formatCurrency(saleTotal(sale))}</span>
                    <span className="flex gap-2">
                      <Button variant="secondary" onClick={() => setReceipt(sale)}>
                        View
                      </Button>
                      {sale.refunded ? (
                        <Badge size="sm" tone="neutral">Refunded</Badge>
                      ) : (
                        <Button variant="secondary" disabled={waiting} onClick={() => askRefund(sale)}>
                          {waiting ? 'Refund waiting' : 'Refund'}
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </PosPage>
  );
}
