import type { BillingPreferences } from './types';
import { Checkbox, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { formatINR } from '../../../../shared/utils/currency';
import { Line } from '../../front-desk/DeskParts';

interface Props {
  preferences: BillingPreferences;
  totalsByRoute: Record<string, number>;
  onChange: (updates: Partial<BillingPreferences>) => void;
}

const BILLING_ROUTES = ['To Guest', 'To Company'] as const;

/** Who pays for the room and for extras, shown inside the Payments section. */
export function BillingRoutingFields({ preferences, totalsByRoute, onChange }: Props) {
  const needsCompany = preferences.billToCompany || preferences.roomBillTo === 'To Company' || preferences.extrasBillTo === 'To Company';
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Field label="Room bill">
            <SelectField value={preferences.roomBillTo} onChange={(event) => {
              const roomBillTo = event.target.value as BillingPreferences['roomBillTo'];
              onChange({ roomBillTo, billToCompany: roomBillTo === 'To Company' || preferences.extrasBillTo === 'To Company' });
            }}>
              {BILLING_ROUTES.map((route) => <option key={route} value={route}>{route}</option>)}
            </SelectField>
          </Field>
          <Checkbox label="Bill to guest company" checked={preferences.roomBillTo === 'To Company'} onChange={(event) => {
            const roomBillTo = event.target.checked ? 'To Company' : 'To Guest';
            onChange({ roomBillTo, billToCompany: event.target.checked || preferences.extrasBillTo === 'To Company' });
          }} />
          <Checkbox label="No post" checked={preferences.noPost} onChange={(event) => onChange({ noPost: event.target.checked })} />
        </div>
        <div className="flex flex-col gap-2">
          <Field label="Extras">
            <SelectField value={preferences.extrasBillTo} onChange={(event) => {
              const extrasBillTo = event.target.value as BillingPreferences['extrasBillTo'];
              onChange({ extrasBillTo, billToCompany: extrasBillTo === 'To Company' || preferences.roomBillTo === 'To Company' });
            }}>
              {BILLING_ROUTES.map((route) => <option key={route} value={route}>{route}</option>)}
            </SelectField>
          </Field>
          <Checkbox label="Bill to guest company" checked={preferences.extrasBillTo === 'To Company'} onChange={(event) => {
            const extrasBillTo = event.target.checked ? 'To Company' : 'To Guest';
            onChange({ extrasBillTo, billToCompany: event.target.checked || preferences.roomBillTo === 'To Company' });
          }} />
        </div>
      </div>

      {needsCompany && <div className="pms-panel grid grid-cols-1 gap-3 @xs:grid-cols-2">
          <Field label="Company name">
            <TextField value={preferences.companyName} onChange={(event) => onChange({ companyName: event.target.value })} placeholder="Company or account name" />
          </Field>
          <Field label="Corporate GSTIN">
            <TextField value={preferences.companyGst} onChange={(event) => onChange({ companyGst: event.target.value.toUpperCase() })} placeholder="Optional" />
          </Field>
      </div>}

      <div className="pms-panel pms-panel-sunken">
        <h3 className="mb-2 text-label font-semibold text-ink">Estimated billing split</h3>
        <dl className="flex flex-col gap-2">
          {Object.entries(totalsByRoute).map(([route, amount]) => <Line key={route} label={route}>{formatINR(amount)}</Line>)}
        </dl>
      </div>
    </div>
  );
}
