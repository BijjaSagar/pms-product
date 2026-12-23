import { useState } from 'react';
import { flushSync } from 'react-dom';
import * as Lucide from 'lucide-react';
import { Button, Checkbox, IconButton, SelectField, TextArea, TextField } from '../shared/components/ui/primitives';
import type { PosGuestRow } from '../shared/services/posApi';
import { useAuth } from '../shared/features/auth/AuthContext';
import { formatCurrency } from '../shared/utils/currency';
import { toast } from '../shared/utils/toast';
import { ApprovalDialog } from './PosApprovalDialog';
import { MergeTablesDialog } from './PosMergeDialog';
import { MoveTableDialog } from './PosMoveDialog';
import { usePos } from './posContext';
import { billOf, lineFor, onSale, placeOf, titleOf, type MenuItem, type OrderLine, type OrderType, type PosTable } from './posData';

const ORDER_TYPES: { id: OrderType; icon: Lucide.LucideIcon }[] = [
  { id: 'Dine In', icon: Lucide.Armchair },
  { id: 'Delivery', icon: Lucide.Bike },
  { id: 'Room', icon: Lucide.BedDouble },
];

type Detail = 'customer' | 'guests' | 'note' | 'waiter';
type Method = 'Cash' | 'Card' | 'UPI' | 'Room';

const METHODS: { id: Method; label: string; icon: Lucide.LucideIcon }[] = [
  { id: 'Cash', label: 'Cash', icon: Lucide.Banknote },
  { id: 'Card', label: 'Card', icon: Lucide.CreditCard },
  { id: 'UPI', label: 'UPI', icon: Lucide.QrCode },
  { id: 'Room', label: 'Room', icon: Lucide.BedDouble },
];

/** From here down the waiter is told how many of a dish are left. */
const FEW_LEFT = 10;

const unsentOf = (lines: OrderLine[]) => lines.filter((line) => line.qty > line.sent).map((line) => ({ ...line, qty: line.qty - line.sent }));

/** The order screen: menu categories on the left, dishes in the middle, the order on the right. */
export function PosOrder({ table, onBack, onMoved, onBill }: { table: PosTable; onBack: () => void; onMoved: (tableId: string) => void; onBill: (tableId: string) => void }) {
  const { me, can } = useAuth();
  const { outlets, menu, categories: listed, approvals, openShifts, changeTable, saveOrder, send, discount, settle, inHouse, voidOne, voidSent, askVoid } = usePos();
  /** A sent line waiting for a reason, and maybe a PIN, before it is voided. */
  const [voiding, setVoiding] = useState<OrderLine | null>(null);
  const [comping, setComping] = useState(false);
  const [merging, setMerging] = useState(false);
  const [moving, setMoving] = useState(false);
  const categories = listed.map(({ name }) => name).filter((name) => menu.some((item) => item.category === name));
  const [picked, setPicked] = useState('');
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [method, setMethod] = useState<Method>(table.reservationId ? 'Room' : 'Cash');
  /** Whose room pays for a table's bill; a room order knows already. */
  const [guests, setGuests] = useState<PosGuestRow[] | null>(null);
  const [stayId, setStayId] = useState('');
  const [paid, setPaid] = useState(false);
  const [slip, setSlip] = useState<'bill' | 'kot'>('kot');
  const [slipLines, setSlipLines] = useState<OrderLine[]>([]);
  const [busy, setBusy] = useState(false);

  const category = categories.includes(picked) ? picked : (categories[0] ?? '');
  const wanted = search.trim().toLowerCase();
  // A search looks through the whole menu, not only the category on show.
  const items = menu.filter((item) => (wanted ? item.name.toLowerCase().includes(wanted) : item.category === category));
  const canOrder = can('pos.manage');
  const canSettle = can('pos.settle');
  const unsent = table.lines.some((line) => line.qty > line.sent);
  const empty = table.lines.length === 0;
  const bill = billOf(table.lines, table.discount);
  const outlet = outlets.find((entry) => entry.id === table.outletId)?.name;
  const orderType = table.orderType ?? 'Dine In';
  const waiting = (line: OrderLine) => approvals.some((entry) => entry.status === 'waiting' && entry.lineId === line.key);

  const add = (item: MenuItem) => {
    const same = table.lines.find((line) => line.itemId === item.id && line.note === '' && line.sent === 0);
    const lines = same ? table.lines.map((line) => (line === same ? { ...line, qty: line.qty + 1 } : line)) : [...table.lines, lineFor(item, 1)];
    changeTable({ ...table, lines, billAsked: false });
  };

  const addByCode = () => {
    const item = menu.find((entry) => entry.code === Number(code));
    if (!item || !onSale(item, table.outletId)) {
      toast(item ? 'Out of stock' : 'No dish with that code', { detail: item?.name ?? code, tone: 'info' });
      return;
    }
    add(item);
    setCode('');
  };

  // One more of what the kitchen already has is a new line, so it gets its own ticket.
  const addOne = (line: OrderLine) => {
    if (line.sent === 0) {
      changeTable({ ...table, billAsked: false, lines: table.lines.map((entry) => (entry.key === line.key ? { ...entry, qty: entry.qty + 1 } : entry)) });
      return;
    }
    const item = menu.find((entry) => entry.id === line.itemId);
    if (item && onSale(item, table.outletId)) add(item);
    else toast('Out of stock', { detail: line.name, tone: 'info' });
  };

  const setNote = (key: string, note: string) => changeTable({ ...table, lines: table.lines.map((line) => (line.key === key ? { ...line, note } : line)) });

  // An item not yet sent simply comes off. A sent one is a void, which needs the permission or a manager.
  const remove = (line: OrderLine) => {
    if (line.qty > line.sent) voidOne(table.id, line.key);
    else setVoiding(line);
  };

  const chooseMethod = (next: Method) => {
    setMethod(next);
    if (next !== 'Room' || table.reservationId) return;
    setGuests(null);
    setStayId('');
    void inHouse().then(setGuests, (error: Error) => toast('Guests could not be loaded', { detail: error.message, tone: 'danger' }));
  };

  const complimentary = (on: boolean) => {
    if (can('pos.discount')) void discount(table.id, on ? 100 : 0, 'Complimentary');
    else if (on) setComping(true);
    else void discount(table.id, 0, '');
  };

  const print = (kind: 'bill' | 'kot', lines: OrderLine[]) => {
    // The slip has to be on the page when the print box opens, and before the screen moves on to billing.
    flushSync(() => {
      setSlip(kind);
      setSlipLines(lines);
    });
    window.print();
  };

  /** One thing at a time, so a second tap cannot pay or send twice. */
  const once = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const kot = (andPrint: boolean) =>
    once(async () => {
      const pending = unsentOf(table.lines);
      if ((await send(table)) && andPrint) print('kot', pending);
    });

  const save = () =>
    once(async () => {
      if (paid && canSettle) {
        if (!openShifts.some((shift) => shift.outletId === table.outletId)) {
          toast('Open a shift first', { detail: 'Payments are taken inside a shift.', tone: 'info' });
          return;
        }
        const reservationId = method === 'Room' ? (table.reservationId ?? stayId) : undefined;
        if (method === 'Room' && !reservationId) {
          toast('Choose the guest to charge', { tone: 'info' });
          return;
        }
        if (unsent && !(await send(table))) return;
        const sale = await settle(table, bill.total > 0 ? [{ method, amount: bill.total, reservationId }] : []);
        if (!sale) return;
        toast('Bill settled', { detail: `#${sale.number} · ${formatCurrency(bill.total)}`, tone: 'success' });
      } else {
        if (canOrder && !(await saveOrder(table.id))) return;
        toast('Order saved', { detail: titleOf(table), tone: 'success' });
      }
      onBack();
    });

  /** Sends what is left, marks the bill as asked and, for a cashier, opens it to take payment. */
  const toBilling = () =>
    once(async () => {
      if (canOrder) {
        changeTable({ ...table, billAsked: true });
        if (!(await (unsent ? send(table) : saveOrder(table.id)))) return;
      }
      if (canSettle) onBill(table.id);
    });

  const icon = (id: Detail, label: string, Icon: Lucide.LucideIcon, value?: string) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={detail === id}
      disabled={!canOrder}
      onClick={() => setDetail(detail === id ? null : id)}
      className={`relative flex min-h-14 min-w-11 xl:min-w-14 cursor-pointer flex-col items-center justify-center gap-0.5 border-r border-border px-2 disabled:cursor-not-allowed disabled:opacity-60 ${detail === id ? 'bg-primary/10 text-primary' : 'text-ink'}`}
    >
      <Icon size={18} aria-hidden="true" />
      {value && <span className="max-w-16 truncate text-micro font-bold text-primary">{value}</span>}
    </button>
  );

  const softButton = 'cursor-not-allowed rounded-lg border border-border bg-muted-surface px-3 py-1.5 text-label font-semibold text-ink-muted';
  const soon = 'Not available yet';

  return (
    <>
      <div className="grid min-h-full grid-cols-1 bg-surface md:h-full md:min-h-0 md:grid-cols-[132px_minmax(0,1fr)_340px] xl:grid-cols-[180px_minmax(0,1fr)_minmax(420px,40%)] print:hidden">
        <nav aria-label="Menu categories" className="no-scrollbar flex min-h-0 overflow-x-auto border-b border-border md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
          <button type="button" onClick={onBack} className="flex min-h-12 flex-none cursor-pointer items-center gap-2 border-r border-border px-3 text-label font-bold text-primary md:border-b md:border-r-0">
            <Lucide.ArrowLeft size={15} aria-hidden="true" /> Floor
          </button>
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={!wanted && category === name}
              onClick={() => {
                setPicked(name);
                setSearch('');
              }}
              className={`min-h-12 flex-none cursor-pointer whitespace-nowrap border-r border-border px-3 text-left text-body md:whitespace-normal md:border-b md:border-r-0 ${
                !wanted && category === name ? 'bg-primary/10 font-bold text-primary' : 'text-ink hover:bg-muted-surface'
              }`}
            >
              {name}
            </button>
          ))}
        </nav>

        <section aria-label="Dishes" className="flex min-h-0 min-w-0 flex-col bg-muted-surface md:border-r md:border-border">
          <div className="flex flex-none flex-wrap gap-2 border-b border-border bg-surface p-2">
            <div className="min-w-32 flex-1">
              <TextField aria-label="Search item" placeholder="Search item" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="min-w-24 flex-1">
              <TextField aria-label="Short code" placeholder="Short code" inputMode="numeric" value={code} disabled={!canOrder} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && code && addByCode()} />
            </div>
          </div>
          <ul className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-2 lg:grid-cols-3 2xl:grid-cols-5">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!canOrder || !onSale(item, table.outletId)}
                  onClick={() => add(item)}
                  className="flex min-h-[72px] w-full cursor-pointer flex-col justify-center gap-1 rounded-md border border-l-4 border-border border-l-primary bg-surface px-3 py-2 text-left transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="text-body font-semibold text-ink">{item.name}</span>
                  <span className="tnum text-micro text-ink-muted">
                    {onSale(item, table.outletId) ? formatCurrency(item.price) : 'Out of stock'} · {item.code}
                  </span>
                  {item.available && item.left[table.outletId] > 0 && item.left[table.outletId] <= FEW_LEFT && (
                    <span className="tnum text-micro font-semibold text-warning-text">Only {item.left[table.outletId]} left</span>
                  )}
                </button>
              </li>
            ))}
            {items.length === 0 && <li className="col-span-full py-8 text-center text-label text-ink-muted">No dish found.</li>}
          </ul>
        </section>

        <aside aria-label="Order" className="flex min-h-0 min-w-0 flex-col border-t border-border md:overflow-y-auto md:border-t-0">
          <div className="grid flex-none grid-cols-3 border-b border-border" role="group" aria-label="Order type">
            {ORDER_TYPES.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={orderType === id}
                disabled={!canOrder || orderType !== id}
                title={orderType === id ? undefined : 'Start another kind of order from the floor'}
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border-b-2 text-body font-semibold disabled:cursor-not-allowed ${orderType === id ? 'border-primary bg-primary/10 text-primary' : 'border-transparent text-ink'}`}
              >
                <Icon size={16} aria-hidden="true" />
                {id}
              </button>
            ))}
          </div>

          <div className="flex flex-none items-stretch border-b border-border">
            <button type="button" onClick={onBack} title="Back to the floor" aria-label={`${titleOf(table)}, back to the floor`} className="flex min-h-14 min-w-11 xl:min-w-14 cursor-pointer flex-col items-center justify-center border-r border-border px-2">
              <Lucide.Armchair size={18} aria-hidden="true" />
              <span className="text-micro font-bold text-primary">{placeOf(table)}</span>
            </button>
            {icon('customer', 'Customer', Lucide.User, table.customer)}
            {icon('guests', 'Guests', Lucide.Users, table.guests ? String(table.guests) : undefined)}
            {icon('note', 'Order notes', Lucide.MessageSquare, table.note ? 'Added' : undefined)}
            {icon('waiter', 'Waiter', Lucide.UserPlus, table.waiter)}
            {!table.takeaway && (
              <button
                type="button"
                title={empty ? 'Nothing to move yet' : 'Change table'}
                aria-label="Change table"
                disabled={!canOrder || empty || busy}
                onClick={() => setMoving(true)}
                className="flex min-h-14 min-w-11 xl:min-w-14 cursor-pointer flex-col items-center justify-center border-r border-border px-2 text-ink disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lucide.ArrowRightLeft size={18} aria-hidden="true" />
              </button>
            )}
            {!table.takeaway && (
              <button
                type="button"
                title="Merge tables"
                aria-label="Merge tables"
                disabled={!canOrder || busy}
                onClick={() => setMerging(true)}
                className="flex min-h-14 min-w-11 xl:min-w-14 cursor-pointer flex-col items-center justify-center border-r border-border px-2 text-ink disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lucide.Combine size={18} aria-hidden="true" />
              </button>
            )}
            <span className="ml-auto flex min-w-0 items-center bg-warning-bg px-2 text-label font-bold text-warning-text">
              <span className="truncate">{outlet}</span>
            </span>
          </div>

          {detail && (
            <div className="flex flex-none items-start gap-2 border-b border-border bg-muted-surface p-2">
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                {detail === 'customer' && (
                  <>
                    <TextField autoFocus aria-label="Customer name" placeholder="Customer name" maxLength={60} value={table.customer ?? ''} onChange={(e) => changeTable({ ...table, customer: e.target.value })} />
                    <TextField aria-label="Customer phone" placeholder="Phone" inputMode="tel" maxLength={15} value={table.phone ?? ''} onChange={(e) => changeTable({ ...table, phone: e.target.value })} />
                  </>
                )}
                {detail === 'guests' && (
                  <TextField autoFocus type="number" min={1} aria-label="Number of guests" placeholder="Number of guests" value={table.guests ?? ''} onChange={(e) => changeTable({ ...table, guests: Math.max(0, Math.floor(Number(e.target.value))) || undefined })} />
                )}
                {detail === 'note' && (
                  <TextArea autoFocus className="w-full" rows={2} aria-label="Order notes" placeholder="Note for the whole order" maxLength={200} value={table.note ?? ''} onChange={(e) => changeTable({ ...table, note: e.target.value })} />
                )}
                {detail === 'waiter' && <p className="text-label text-ink">Order taken by {table.waiter ?? me?.user.fullName}</p>}
              </div>
              <Button variant="secondary" onClick={() => setDetail(null)}>
                Done
              </Button>
            </div>
          )}

          <div className="grid flex-none grid-cols-[minmax(0,1fr)_96px_72px] items-center gap-2 border-b border-border px-3 py-2 text-micro font-bold uppercase text-ink-secondary">
            <span className="flex items-center justify-between gap-2">
              Items
              <button type="button" aria-pressed={checking} onClick={() => setChecking((on) => !on)} className={`cursor-pointer uppercase underline ${checking ? 'text-primary' : ''}`}>
                Check items
              </button>
            </span>
            <span className="text-center">Qty.</span>
            <span className="text-right">Price</span>
          </div>

          <div className="min-h-40 flex-1 overflow-y-auto">
            {empty ? (
              <div className="flex h-full min-h-40 flex-col items-center justify-center gap-1 p-4 text-center">
                <Lucide.UtensilsCrossed size={44} className="text-ink-muted" aria-hidden="true" />
                <p className="text-title font-bold text-ink">No Item Selected</p>
                <p className="text-label text-ink-secondary">{canOrder ? 'Please select an item from the menu' : 'No order on this table.'}</p>
              </div>
            ) : (
              <ul className="divide-y divide-divider">
                {table.lines.map((line) => {
                  const editable = canOrder && line.qty > line.sent;
                  return (
                    <li key={line.key} className="flex flex-col gap-1 px-3 py-2 text-label">
                      <div className="grid grid-cols-[minmax(0,1fr)_96px_72px] items-center gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          {checking && (
                            <Checkbox
                              aria-label={`Checked ${line.name}`}
                              checked={checked.includes(line.key)}
                              onChange={(e) => setChecked((all) => (e.target.checked ? [...all, line.key] : all.filter((key) => key !== line.key)))}
                            />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-ink">{line.name}</span>
                            <span className={line.qty > line.sent ? 'text-micro font-semibold text-warning-text' : 'text-micro text-ink-secondary'}>
                              {waiting(line) ? 'Void waiting for approval' : line.qty > line.sent ? `${line.qty - line.sent} not sent` : 'With the kitchen'}
                            </span>
                          </span>
                          {editable && (
                            <IconButton variant="plain" title={`Note for ${line.name}`} aria-label={`Note for ${line.name}`} aria-expanded={noteFor === line.key} onClick={() => setNoteFor(noteFor === line.key ? null : line.key)}>
                              <Lucide.NotebookPen size={15} className={line.note ? 'text-primary' : 'text-ink-muted'} />
                            </IconButton>
                          )}
                        </span>
                        <span className="flex items-center justify-center gap-1">
                          {canOrder && (
                            <IconButton title={`Remove one ${line.name}`} aria-label={`Remove one ${line.name}`} disabled={waiting(line)} onClick={() => remove(line)}>
                              <Lucide.Minus size={14} />
                            </IconButton>
                          )}
                          <span className="tnum min-w-5 text-center font-bold text-ink">{line.qty}</span>
                          {canOrder && (
                            <IconButton title={`Add one ${line.name}`} aria-label={`Add one ${line.name}`} onClick={() => addOne(line)}>
                              <Lucide.Plus size={14} />
                            </IconButton>
                          )}
                        </span>
                        <span className="tnum text-right font-bold text-ink">{formatCurrency(line.price * line.qty)}</span>
                      </div>
                      {editable && noteFor === line.key ? (
                        <TextField autoFocus aria-label={`Kitchen note for ${line.name}`} placeholder="Note for the kitchen" value={line.note} maxLength={60} onChange={(e) => setNote(line.key, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setNoteFor(null)} />
                      ) : line.note ? (
                        <span className="text-ink-secondary">Note: {line.note}</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-none justify-center border-t border-border">
            <button type="button" aria-expanded={breakdown} aria-label="Bill details" onClick={() => setBreakdown((open) => !open)} className="cursor-pointer px-6 text-ink-secondary">
              {breakdown ? <Lucide.ChevronDown size={16} /> : <Lucide.ChevronUp size={16} />}
            </button>
          </div>
          {breakdown && (
            <dl className="tnum flex flex-none flex-col gap-0.5 px-3 pb-2 text-label text-ink-secondary">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{formatCurrency(bill.subtotal)}</dd>
              </div>
              {bill.discount > 0 && (
                <div className="flex justify-between">
                  <dt>Discount {table.discount}%</dt>
                  <dd>{formatCurrency(-bill.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>GST</dt>
                <dd>{formatCurrency(bill.tax)}</dd>
              </div>
            </dl>
          )}

          <div className="flex flex-none flex-wrap items-center gap-2 border-t border-border bg-muted-surface px-3 py-2">
            <button type="button" disabled title={soon} className={softButton}>
              Bogo Offer
            </button>
            <Button variant="secondary" disabled={!canSettle || empty || busy} onClick={() => void toBilling()}>
              Split
            </Button>
            <Checkbox label="Complimentary" checked={table.discount === 100} disabled={!canOrder || empty} onChange={(e) => complimentary(e.target.checked)} />
            <span title={soon} className="opacity-60">
              <Checkbox label="Sales Return" disabled checked={false} readOnly />
            </span>
            <p className="ml-auto flex items-baseline gap-2 text-title font-bold text-ink">
              Total <span className="tnum text-disp2">{formatCurrency(bill.total)}</span>
            </p>
          </div>

          {canSettle && (
            <>
              <div className="grid flex-none grid-cols-4 border-t border-border" role="group" aria-label="Payment method">
                {METHODS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={method === id}
                    onClick={() => chooseMethod(id)}
                    className={`flex min-h-10 cursor-pointer items-center justify-center gap-1 border-r border-border text-label font-semibold last:border-r-0 ${method === id ? 'bg-success-bg text-success-text' : 'text-ink'}`}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
              {method === 'Room' && !table.reservationId && (
                <div className="flex-none border-t border-border px-3 py-2">
                  <SelectField aria-label="Guest to charge" value={stayId} onChange={(e) => setStayId(e.target.value)}>
                    <option value="">{guests === null ? 'Loading guests…' : guests.length ? 'Choose the guest' : 'No one is checked in'}</option>
                    {guests?.map((guest) => (
                      <option key={guest.reservationId} value={guest.reservationId}>
                        {`Room ${guest.rooms} · ${guest.guestName}${guest.billedTo === 'COMPANY' ? ' (company pays)' : ''}`}
                      </option>
                    ))}
                  </SelectField>
                </div>
              )}
              <div className="flex flex-none flex-wrap items-center justify-center gap-3 border-t border-border px-3 py-2">
                <Checkbox label={method === 'Room' ? `Charge to ${table.room ?? 'room'}` : "It's Paid"} checked={paid} onChange={(e) => setPaid(e.target.checked)} />
                <span title={soon} className="opacity-60">
                  <Checkbox label="Loyalty" disabled checked={false} readOnly />
                </span>
                <button type="button" disabled title={soon} className={softButton}>
                  Virtual Wallet
                </button>
              </div>
            </>
          )}

          <div className="flex flex-none flex-wrap justify-center gap-2 border-t border-border px-3 py-2">
            <Button variant="primary" disabled={!canOrder || empty || busy} onClick={() => void save()}>
              Save
            </Button>
            <Button
              variant="primary"
              disabled={!canOrder || empty || busy}
              onClick={() => {
                print('bill', table.lines);
                void toBilling();
              }}
            >
              Print &amp; EBill
            </Button>
            <Button variant="secondary" disabled={!canOrder || !unsent || busy} onClick={() => void kot(false)}>
              KOT
            </Button>
            <Button variant="secondary" disabled={!canOrder || !unsent || busy} onClick={() => void kot(true)}>
              KOT &amp; Print
            </Button>
            <Button
              variant="secondary"
              disabled={!canOrder || empty || busy}
              onClick={() =>
                void once(async () => {
                  if (!(await saveOrder(table.id))) return;
                  toast('Order on hold', { detail: titleOf(table), tone: 'info' });
                  onBack();
                })
              }
            >
              Hold
            </Button>
          </div>
        </aside>
      </div>

      <div className="hidden text-body text-ink print:block">
        <p className="font-bold">
          {slip === 'kot' ? 'Kitchen order' : 'Bill'} · {outlet} · {titleOf(table)}{table.takeaway ? '' : ` · ${orderType}`}
        </p>
        {slipLines.map((line) => (
          <p key={line.key}>
            {line.qty} × {line.name}
            {slip === 'bill' ? ` — ${formatCurrency(line.price * line.qty)}` : line.note ? ` (${line.note})` : ''}
          </p>
        ))}
        {slip === 'bill' ? (
          <p className="font-bold">
            Tax {formatCurrency(billOf(slipLines, table.discount).tax)} · Total {formatCurrency(billOf(slipLines, table.discount).total)}
          </p>
        ) : (
          table.note && <p>Note: {table.note}</p>
        )}
      </div>
      {moving && <MoveTableDialog table={table} onMoved={onMoved} onClose={() => setMoving(false)} />}
      {merging && <MergeTablesDialog table={table} onClose={() => setMerging(false)} />}
      {voiding && (
        <ApprovalDialog
          title={`Void 1 × ${voiding.name}`}
          own={can('pos.void')}
          onConfirm={(reason, approval) => voidSent(table.id, voiding.key, reason, approval)}
          onAsk={(reason) => askVoid(table.id, voiding.key, reason)}
          onClose={() => setVoiding(null)}
        />
      )}
      {comping && (
        <ApprovalDialog
          title="Make the bill complimentary"
          own={false}
          initialReason="Complimentary"
          onConfirm={(reason, approval) => discount(table.id, 100, reason, approval)}
          onClose={() => setComping(false)}
        />
      )}
    </>
  );
}
