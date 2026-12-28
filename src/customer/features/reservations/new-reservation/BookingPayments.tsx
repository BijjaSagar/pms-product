import { Banknote, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { Field } from '../../../../shared/components/ui/controls';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { Button, Checkbox, IconButton, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { formatINR } from '../../../../shared/utils/currency';
import { Line } from '../../front-desk/DeskParts';
import { BillSummary, type BillFigures } from './BillSummary';
import { InfoMark } from './InfoMark';
import type { BillingPreferences } from './types';

export type ChargeGroup = 'rooms' | 'addons';

const PAYERS = ['To Guest', 'To Company'] as const;

const HELP = {
  company: 'The company pays, and its name and GSTIN go on the invoice',
  noPost: 'Nothing can be charged to the room: add-ons and restaurant bills are paid at the outlet',
};

const SHARE_LABEL: Record<string, string> = {
  'To Guest': 'Guest pays',
  'To Company': 'Company pays',
  'To Travel Agent': 'Travel agent pays',
  'Direct Settlement': 'Paid at the outlet',
};

/** The payments card of a booking: who pays for what, how it is paid, and the bill. */
export function BookingPayments({
  viewOnly, preferences, split, payAtHotel, notes, bill,
  onPreferences, onPayer, onPayAtHotel, onNotes, onSetDiscount, onCollect,
}: {
  viewOnly: boolean;
  preferences: BillingPreferences;
  /** What each payer comes to with tax, by billing route; empty once the booking no longer owes its charges. */
  split: Record<string, number>;
  payAtHotel: boolean;
  notes: string;
  bill: BillFigures;
  onPreferences: (updates: Partial<BillingPreferences>) => void;
  onPayer: (group: ChargeGroup, payer: string) => void;
  onPayAtHotel: (on: boolean) => void;
  onNotes: (notes: string) => void;
  onSetDiscount: () => void;
  onCollect: () => void;
}) {
  const companyPays = preferences.billToCompany || preferences.roomBillTo === 'To Company' || preferences.extrasBillTo === 'To Company';
  const payers = Object.entries(split).filter(([, amount]) => amount !== 0);
  const [help, setHelp] = useState<keyof typeof HELP | null>(null);
  const infoOf = (topic: keyof typeof HELP, label: string) => !viewOnly && (
    <IconButton
      variant="plain"
      aria-label={label}
      aria-expanded={help === topic}
      title={HELP[topic]}
      onClick={() => setHelp(help === topic ? null : topic)}
    >
      <InfoMark />
    </IconButton>
  );
  const payerFields = (group: ChargeGroup, label: string, value: string) => (
    <>
      <Field label={label}>
        <SelectField value={value} onChange={(e) => onPayer(group, e.target.value)}>
          {PAYERS.map((payer) => <option key={payer} value={payer}>{payer}</option>)}
        </SelectField>
      </Field>
      <div className="flex min-h-(--btn-h) items-center gap-1">
        <Checkbox label="Bill to guest company" checked={value === 'To Company'} onChange={(e) => onPayer(group, e.target.checked ? 'To Company' : 'To Guest')} />
        {group === 'rooms' && infoOf('company', 'About billing to the guest company')}
      </div>
    </>
  );

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle title="Payments and master folio summary" />
      <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @2xl:items-start">
        <div inert={viewOnly} className={`flex min-w-0 flex-col gap-3 ${viewOnly ? 'pms-view-only' : ''}`}>
          <section className="pms-panel" aria-labelledby="who-pays-title">
            <h3 id="who-pays-title" className="mb-2 text-title font-semibold text-ink">Who pays</h3>
            <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1">
                {payerFields('rooms', 'Room bill', preferences.roomBillTo)}
                <div className="flex min-h-(--btn-h) items-center gap-1">
                  <Checkbox label="No post" checked={preferences.noPost} onChange={(e) => onPreferences({ noPost: e.target.checked })} />
                  {infoOf('noPost', 'About no post')}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                {payerFields('addons', 'Extras', preferences.extrasBillTo)}
              </div>
            </div>
            {help && <p role="status" className="mt-2 text-label text-ink-secondary">{HELP[help]}</p>}
            {companyPays && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-hairline pt-3 @md:grid-cols-2">
                <Field label="Company name">
                  <TextField value={preferences.companyName} onChange={(e) => onPreferences({ companyName: e.target.value })} placeholder="Company or account name" />
                </Field>
                <Field label="Company GSTIN">
                  <TextField value={preferences.companyGst} onChange={(e) => onPreferences({ companyGst: e.target.value.toUpperCase() })} placeholder="15 characters" />
                </Field>
              </div>
            )}
            {payers.length > 0 && (
              <dl className="mt-3 flex flex-col gap-2 border-t border-hairline pt-3">
                {payers.map(([route, amount]) => <Line key={route} label={SHARE_LABEL[route] ?? route}>{formatINR(amount)}</Line>)}
              </dl>
            )}
          </section>

          <section className="pms-panel flex flex-col gap-3" aria-labelledby="payment-terms-title">
            <h3 id="payment-terms-title" className="text-title font-semibold text-ink">Payment terms</h3>
            <Checkbox label="Pay at hotel" description="The guest pays on arrival or at check-out" checked={payAtHotel} onChange={(e) => onPayAtHotel(e.target.checked)} />
            <Field label="Payment notes">
              <TextField value={notes} onChange={(e) => onNotes(e.target.value)} placeholder="Card held, transfer expected" />
            </Field>
          </section>
        </div>

        {/* Not locked while viewing, so the tax break-up can be opened. */}
        <div className="flex min-w-0 flex-col gap-3">
          <BillSummary bill={bill} onSetDiscount={viewOnly ? undefined : onSetDiscount} />
          {bill.payments > 0 && bill.payableAtHotel === 0 ? (
            <p className="pms-notice pms-notice-success flex items-center gap-2"><CircleCheck size={16} aria-hidden="true" /> Nothing left to pay</p>
          ) : !viewOnly && bill.payableAtHotel > 0 ? (
            <Button onClick={onCollect} className="w-full justify-center">
              <Banknote size={16} aria-hidden="true" /> Collect payment
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
