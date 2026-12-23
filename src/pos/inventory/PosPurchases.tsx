import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../shared/components/ui/display';
import { FilterChips, OpsError } from '../../shared/components/ui/ops';
import { ConfirmDialog, Modal } from '../../shared/components/ui/overlays';
import { Button, Checkbox, IconButton, SelectField, TextField } from '../../shared/components/ui/primitives';
import { posStockApi, type Purchase, type StockItem, type Supplier } from '../../shared/services/posStockApi';
import { formatCurrency } from '../../shared/utils/currency';
import { todayIso } from '../../shared/utils/date';
import { toast } from '../../shared/utils/toast';
import { usePos } from '../posContext';
import { newId } from '../posData';
import { Empty } from '../PosPage';
import { qtyText, shortUnit, typedNumber } from '../stockUnits';
import { attempt, useServer } from '../useServer';
import { dayAndTime } from './stockText';

const FORM = 'pos-purchase-form';
const STATUS = {
  ORDERED: { label: 'Ordered', tone: 'info' },
  PART_RECEIVED: { label: 'Partly received', tone: 'warning' },
  RECEIVED: { label: 'Received', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
} as const;
const isOpen = (purchase: Purchase) => purchase.status === 'ORDERED' || purchase.status === 'PART_RECEIVED';
const total = (lines: { qty: string; price: string }[]) => lines.reduce((sum, line) => sum + (typedNumber(line.qty) ?? 0) * (typedNumber(line.price) ?? 0), 0);

function NewPurchaseDialog({ propertyId, items, suppliers, onClose, onSaved }: { propertyId: string; items: StockItem[]; suppliers: Supplier[]; onClose: () => void; onSaved: () => void }) {
  const { outlets } = usePos();
  const [key] = useState(newId);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? '');
  const [expectedOn, setExpectedOn] = useState('');
  const [note, setNote] = useState('');
  const [received, setReceived] = useState(false);
  const [invoice, setInvoice] = useState('');
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState([{ id: newId(), itemId: '', qty: '', price: '' }]);
  const change = (id: string, next: Partial<(typeof lines)[number]>) => setLines(lines.map((line) => (line.id === id ? { ...line, ...next } : line)));
  const ready = lines.flatMap((line) => {
    const [qty, unitPrice] = [typedNumber(line.qty), typedNumber(line.price)];
    return line.itemId && qty && unitPrice !== null ? [{ stockItemId: line.itemId, qty, unitPrice }] : [];
  });
  const valid = supplierId && outletId && ready.length > 0 && ready.length === lines.length;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const done = await attempt(() =>
      posStockApi.order(propertyId, key, { supplierId, outletId, note: note.trim(), lines: ready, ...(received ? { received, invoiceNumber: invoice.trim() } : expectedOn ? { expectedOn } : {}) }),
    );
    setSaving(false);
    if (!done) return;
    onSaved();
    toast(received ? 'Purchase received' : 'Purchase ordered', { detail: suppliers.find((supplier) => supplier.id === supplierId)?.name, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="New purchase"
      footer={
        <>
          <span className="tnum mr-auto self-center text-title font-bold text-ink">{formatCurrency(total(lines))}</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            {received ? 'Add to stock' : 'Order'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="flex flex-col gap-4 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Supplier" required>
            <SelectField value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="For outlet" required>
            <SelectField value={outletId} onChange={(e) => setOutletId(e.target.value)}>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </SelectField>
          </Field>
        </div>
        <Checkbox label="The goods are already here" checked={received} onChange={(e) => setReceived(e.target.checked)} />
        <fieldset className="flex flex-col gap-2">
          <legend className="pms-label mb-1.5">Items</legend>
          {lines.map((line) => {
            const item = items.find((entry) => entry.id === line.itemId);
            return (
              <div key={line.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-xl border border-border p-2 sm:grid-cols-[2fr_1fr_1fr_auto] sm:border-0 sm:p-0">
                <SelectField
                  className="col-span-3 sm:col-span-1"
                  aria-label="Stock item"
                  value={line.itemId}
                  onChange={(e) => {
                    const next = items.find((entry) => entry.id === e.target.value);
                    change(line.id, { itemId: e.target.value, price: next && Number(next.cost) ? String(Number(next.cost)) : line.price });
                  }}
                >
                  <option value="">Choose an item</option>
                  {items
                    .filter((entry) => entry.id === line.itemId || !lines.some((other) => other.itemId === entry.id))
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                </SelectField>
                <TextField type="number" min={0} step="any" aria-label={`Quantity of ${item?.name ?? 'the item'}`} placeholder={item ? `Quantity (${shortUnit(item.unit)})` : 'Quantity'} value={line.qty} onChange={(e) => change(line.id, { qty: e.target.value })} />
                <TextField type="number" min={0} step="0.01" aria-label={`Price of ${item?.name ?? 'the item'}`} placeholder={item ? `Price of one ${shortUnit(item.unit)}` : 'Price'} value={line.price} onChange={(e) => change(line.id, { price: e.target.value })} />
                <IconButton title="Take this line off" aria-label="Take this line off" disabled={lines.length === 1} className="disabled:opacity-40" onClick={() => setLines(lines.filter((entry) => entry.id !== line.id))}>
                  <Lucide.X size={14} />
                </IconButton>
              </div>
            );
          })}
          <Button className="self-start" icon={<Lucide.Plus size={14} />} disabled={lines.length >= items.length} onClick={() => setLines([...lines, { id: newId(), itemId: '', qty: '', price: '' }])}>
            Add item
          </Button>
        </fieldset>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {received ? (
            <Field label="Invoice number">
              <TextField value={invoice} maxLength={40} onChange={(e) => setInvoice(e.target.value)} />
            </Field>
          ) : (
            <Field label="Expected on">
              <TextField type="date" min={todayIso()} value={expectedOn} onChange={(e) => setExpectedOn(e.target.value)} />
            </Field>
          )}
          <Field label="Note">
            <TextField value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function ReceiveDialog({ propertyId, purchase, onClose, onSaved }: { propertyId: string; purchase: Purchase; onClose: () => void; onSaved: () => void }) {
  const [key] = useState(newId);
  const [invoice, setInvoice] = useState('');
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState(() =>
    purchase.lines.map((line) => ({ ...line, came: String(Math.max(0, Math.round((line.qty - line.received) * 10_000) / 10_000)), price: String(Number(line.unitPrice)) })),
  );
  const change = (id: string, next: { came?: string; price?: string }) => setLines(lines.map((line) => (line.id === id ? { ...line, ...next } : line)));
  const ready = lines.map((line) => ({ lineId: line.id, qty: line.came.trim() === '' ? 0 : typedNumber(line.came), unitPrice: typedNumber(line.price) }));
  const checked = ready.flatMap(({ lineId, qty, unitPrice }) => (qty === null || unitPrice === null ? [] : [{ lineId, qty, unitPrice }]));
  const valid = checked.length === lines.length && checked.some((line) => line.qty > 0);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const done = await attempt(() => posStockApi.receive(propertyId, purchase.id, key, { invoiceNumber: invoice.trim(), lines: checked }));
    setSaving(false);
    if (!done) return;
    onSaved();
    toast('Delivery added to stock', { detail: `${purchase.number} · ${purchase.outlet}`, tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Receive ${purchase.number}`}
      subtitle={`From ${purchase.supplier}, into the stock of ${purchase.outlet}. Change what came differently.`}
      footer={
        <>
          <span className="tnum mr-auto self-center text-title font-bold text-ink">{formatCurrency(total(lines.map((line) => ({ qty: line.came, price: line.price }))))}</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            Add to stock
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="flex flex-col gap-4 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <ul className="divide-y divide-divider">
          {lines.map((line) => (
            <li key={line.id} className="grid grid-cols-2 items-end gap-2 py-2.5 sm:grid-cols-[2fr_1fr_1fr]">
              <span className="col-span-2 self-center sm:col-span-1">
                <span className="block text-label font-semibold text-ink">{line.name}</span>
                <span className="tnum text-micro text-ink-muted">
                  Ordered {qtyText(line.qty, line.unit)}
                  {line.received > 0 && `, ${qtyText(line.received, line.unit)} came before`}
                </span>
              </span>
              <Field label={`Came (${shortUnit(line.unit)})`}>
                <TextField type="number" min={0} step="any" aria-label={`${line.name} that came`} value={line.came} onChange={(e) => change(line.id, { came: e.target.value })} />
              </Field>
              <Field label={`Price of one ${shortUnit(line.unit)}`}>
                <TextField type="number" min={0} step="0.01" aria-label={`Price of ${line.name}`} value={line.price} onChange={(e) => change(line.id, { price: e.target.value })} />
              </Field>
            </li>
          ))}
        </ul>
        <Field label="Invoice number">
          <TextField value={invoice} maxLength={40} onChange={(e) => setInvoice(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

export function PosPurchasesTab({ propertyId, items, reloadStock, onSuppliers }: { propertyId: string; items: StockItem[]; reloadStock: () => void; onSuppliers: () => void }) {
  const purchases = useServer(`purchases:${propertyId}`, () => posStockApi.purchases(propertyId));
  const suppliers = useServer(`suppliers:${propertyId}`, () => posStockApi.suppliers(propertyId));
  const [show, setShow] = useState<'open' | 'done'>('open');
  const [adding, setAdding] = useState(false);
  const [receiving, setReceiving] = useState<Purchase | null>(null);
  const [closing, setClosing] = useState<Purchase | null>(null);
  const active = suppliers.data?.filter((supplier) => supplier.active) ?? [];
  const stocked = items.filter((item) => item.active);
  const open = purchases.data?.filter(isOpen) ?? [];
  const done = purchases.data?.filter((purchase) => !isOpen(purchase)) ?? [];
  const shown = show === 'open' ? open : done;
  const problem = purchases.problem ?? suppliers.problem;
  const saved = () => {
    purchases.reload();
    reloadStock();
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips label="Show" value={show} onChange={setShow} options={[{ id: 'open', label: 'Waiting for goods', count: open.length }, { id: 'done', label: 'Finished', count: done.length }]} />
        <Button variant="primary" icon={<Lucide.Plus size={14} />} disabled={!active.length || !stocked.length} onClick={() => setAdding(true)}>
          New purchase
        </Button>
      </div>
      {problem && (
        <OpsError
          message={problem}
          onRetry={() => {
            purchases.reload();
            suppliers.reload();
          }}
        />
      )}
      {suppliers.data && !active.length && (
        <p className="text-label text-ink-secondary">
          Add a supplier first.{' '}
          <Button variant="link" onClick={onSuppliers}>
            Go to Suppliers
          </Button>
        </p>
      )}
      {active.length > 0 && !stocked.length && <p className="text-label text-ink-secondary">Add stock items first, on the Stock tab.</p>}
      {!purchases.data && !problem && <p className="py-8 text-center text-label text-ink-muted">Loading the purchases…</p>}
      {purchases.data && shown.length === 0 && (
        <Empty icon={Lucide.Truck} title={show === 'open' ? 'Nothing on order' : 'No finished purchases'} hint="Order from a supplier, or record goods that are already here." />
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {shown.map((purchase) => (
          <Card key={purchase.id}>
            <CardTitle
              icon={Lucide.Truck}
              title={`${purchase.number} · ${purchase.supplier}`}
              subtitle={`For ${purchase.outlet} · ${dayAndTime(purchase.at)} by ${purchase.by}`}
              badge={
                <Badge tone={STATUS[purchase.status].tone} size="sm">
                  {STATUS[purchase.status].label}
                </Badge>
              }
            />
            <ul className="divide-y divide-divider text-label">
              {purchase.lines.map((line) => (
                <li key={line.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 flex-1 text-ink">{line.name}</span>
                  <span className="tnum text-right text-ink-secondary">
                    {purchase.status === 'ORDERED' || purchase.status === 'CANCELLED' ? qtyText(line.qty, line.unit) : `${qtyText(line.received, line.unit)} of ${qtyText(line.qty, line.unit)}`} × {formatCurrency(Number(line.unitPrice))}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-divider pt-2 text-label font-bold text-ink">
              Ordered <span className="tnum">{formatCurrency(Number(purchase.total))}</span>
            </p>
            {purchase.receipts.map((receipt) => (
              <p key={receipt.id} className="mt-1 flex justify-between gap-3 text-label text-ink-secondary">
                <span>
                  Came {dayAndTime(receipt.at)} · {receipt.by}
                  {receipt.invoiceNumber && ` · invoice ${receipt.invoiceNumber}`}
                </span>
                <span className="tnum">{formatCurrency(Number(receipt.total))}</span>
              </p>
            ))}
            {purchase.expectedOn && isOpen(purchase) && <p className="mt-2 text-label text-ink-secondary">Expected on {purchase.expectedOn}</p>}
            {purchase.note && <p className="mt-2 break-words text-label text-ink-secondary">{purchase.note}</p>}
            {isOpen(purchase) && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" icon={<Lucide.PackageCheck size={14} />} onClick={() => setReceiving(purchase)}>
                  Receive
                </Button>
                <Button onClick={() => setClosing(purchase)}>{purchase.status === 'ORDERED' ? 'Cancel order' : 'Nothing more will come'}</Button>
              </div>
            )}
          </Card>
        ))}
      </div>
      {adding && <NewPurchaseDialog propertyId={propertyId} items={stocked} suppliers={active} onClose={() => setAdding(false)} onSaved={saved} />}
      {receiving && <ReceiveDialog propertyId={propertyId} purchase={receiving} onClose={() => setReceiving(null)} onSaved={saved} />}
      {closing && (
        <ConfirmDialog
          open
          onClose={() => setClosing(null)}
          title={closing.status === 'ORDERED' ? `Cancel ${closing.number}?` : `Finish ${closing.number}?`}
          body={closing.status === 'ORDERED' ? 'Nothing of it has come. It can no longer be received.' : 'What came stays in stock. The rest can no longer be received.'}
          confirmLabel={closing.status === 'ORDERED' ? 'Cancel order' : 'Finish'}
          danger={closing.status === 'ORDERED'}
          onConfirm={async () => {
            await attempt(() => posStockApi.closePurchase(propertyId, closing.id));
            purchases.reload();
          }}
        />
      )}
    </>
  );
}
