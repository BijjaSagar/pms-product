import { TicketPercent } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, IconButton } from '../../../../shared/components/ui/primitives';
import { formatNumber } from '../../../../shared/utils/currency';
import { Line } from '../../front-desk/DeskParts';
import { InfoMark } from './InfoMark';

export interface BillFigures {
  roomCharges: number;
  addons: number;
  discount: number;
  subTotal: number;
  roomTax: number;
  addonTax: number;
  /** What a cancelled booking or a no-show is charged instead, with tax. */
  closingCharge: number | null;
  payments: number;
  /** What is left to pay, without the part a company pays. */
  payableByGuest: number;
  payableAtHotel: number;
}

const RULE = 'border-t border-dashed border-border';

/** One row of the bill. Its button stands beside the amounts, so they stay on one line down the page. */
function Row({ label, value, action, className = '' }: { label: string; value: string; action?: ReactNode; className?: string }) {
  return (
    <div className={`relative flex items-baseline justify-between gap-2 py-1.5 text-ink ${className}`}>
      <dt className="min-w-0">{label}</dt>
      <dd className="tnum flex-none">
        {value}
        {action && <span className="absolute left-full top-1/2 ml-1 flex -translate-y-1/2">{action}</span>}
      </dd>
    </div>
  );
}

/** The bill of a booking from its charges down to what is left to pay. */
export function BillSummary({ bill, onSetDiscount }: { bill: BillFigures; onSetDiscount?: () => void }) {
  const [taxesOpen, setTaxesOpen] = useState(false);
  return (
    <section className="pms-panel" aria-labelledby="bill-summary-title">
      <h3 id="bill-summary-title" className="mb-1 text-title font-semibold text-ink">Bill summary</h3>
      <dl className="mr-10 text-body">
        <Row label="Room charges" value={formatNumber(bill.roomCharges)} />
        <Row label="Add-ons" value={formatNumber(bill.addons)} />
        <Row
          label="Discount"
          value={`(${formatNumber(bill.discount)})`}
          action={onSetDiscount && (
            <IconButton variant="plain" aria-label="Set discount" title="Set discount" onClick={onSetDiscount}>
              <TicketPercent size={16} aria-hidden="true" />
            </IconButton>
          )}
        />
        <Row label="Sub-total" value={formatNumber(bill.subTotal)} className={RULE} />
        <Row
          label="Taxes"
          value={formatNumber(bill.roomTax + bill.addonTax)}
          className={RULE}
          action={
            <IconButton variant="plain" aria-label="Show tax break-up" title="Show tax break-up" onClick={() => setTaxesOpen(true)}>
              <InfoMark />
            </IconButton>
          }
        />
        {bill.closingCharge !== null && <Row label="Charged on closing, with GST" value={formatNumber(bill.closingCharge)} />}
        <Row label="Payments" value={formatNumber(bill.payments)} />
        <Row label="Net payable by guest" value={formatNumber(bill.payableByGuest)} className="text-label font-semibold !text-ink-secondary" />
        <Row label="Net payable at hotel" value={formatNumber(bill.payableAtHotel)} className={`text-title font-semibold ${RULE}`} />
      </dl>
      <div className="mr-10 h-1 border-y border-dashed border-border" aria-hidden="true" />
      {taxesOpen && <TaxBreakup roomTax={bill.roomTax} addonTax={bill.addonTax} onClose={() => setTaxesOpen(false)} />}
    </section>
  );
}

/** GST on a stay goes half to the centre and half to the state of the hotel, wherever the guest lives. */
function TaxBreakup({ roomTax, addonTax, onClose }: { roomTax: number; addonTax: number; onClose: () => void }) {
  const rooms = Math.round(roomTax * 100);
  const all = rooms + Math.round(addonTax * 100);
  // The centre gets the odd paisa, as on the invoice; the state's half is the rest, so both add up to the tax.
  const centre = { rooms: Math.round(rooms / 2), all: Math.round(all / 2) };
  const parts = [
    { name: 'CGST', ...centre },
    { name: 'SGST', rooms: rooms - centre.rooms, all: all - centre.all },
  ];
  return (
    <Modal open onClose={onClose} title="Tax break-up" footer={<Button variant="primary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-4">
        {parts.map((part) => (
          <section key={part.name}>
            <h3 className="mb-1 text-body font-semibold text-ink">{part.name}</h3>
            <dl className="flex flex-col gap-1.5 pl-3">
              <Line label="Rooms">{formatNumber(part.rooms / 100)}</Line>
              {addonTax !== 0 && <Line label="Add-ons">{formatNumber((part.all - part.rooms) / 100)}</Line>}
              <div className={`border-b pb-1.5 pt-1.5 ${RULE}`}>
                <Line label="Total" strong>{formatNumber(part.all / 100)}</Line>
              </div>
            </dl>
          </section>
        ))}
        <p className="text-label text-ink-secondary">Amounts are rounded to two decimal places</p>
      </div>
    </Modal>
  );
}
