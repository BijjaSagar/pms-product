import { useState } from 'react';
import { Field, RadioChoices } from '../../../../shared/components/ui/controls';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, Checkbox, NumberInput, SelectField, TextArea } from '../../../../shared/components/ui/primitives';
import { formatINR } from '../../../../shared/utils/currency';
import { discountMinorOf, type DiscountTerms } from '../../../../shared/utils/discount';
import { Line } from '../../front-desk/DeskParts';

const NONE: DiscountTerms = { basis: 'NET', by: 'FIXED', value: 0, complimentary: false, note: null };

/** Sets the discount of a booking: an amount or a percentage, off the price before tax or the total with tax. */
export function DiscountDialog({ discount, grossMinor, totalWith, onApply, onClose }: {
  discount: DiscountTerms | null;
  /** Rooms and add-ons before discount and tax. */
  grossMinor: number;
  /** The total with tax for a discount before tax. */
  totalWith: (discountMinor: number) => number;
  onApply: (discount: DiscountTerms | null) => void;
  onClose: () => void;
}) {
  const [terms, setTerms] = useState(discount ?? NONE);
  const set = (changes: Partial<DiscountTerms>) => setTerms((previous) => ({ ...previous, ...changes }));
  const percent = terms.by === 'PERCENT';
  const originalMinor = terms.basis === 'GROSS' ? totalWith(0) : grossMinor;
  const discountMinor = discountMinorOf(terms, grossMinor, totalWith);
  const tooMuch = !terms.complimentary && (percent ? terms.value > 100 : discountMinor > grossMinor);

  const apply = () => {
    if (tooMuch) return;
    const note = terms.note?.trim() || null;
    if (terms.complimentary) onApply({ basis: 'NET', by: 'PERCENT', value: 100, complimentary: true, note });
    else onApply(terms.value > 0 ? { ...terms, note } : null);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Set discount"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={apply} disabled={tooMuch}>Apply discount</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <RadioChoices
          label="Discount type"
          value={terms.basis}
          onChange={(basis) => set({ basis })}
          options={[
            { value: 'NET', title: 'Net', text: 'Off the price before GST', disabled: terms.complimentary },
            { value: 'GROSS', title: 'Gross', text: 'Off the total with GST', disabled: terms.complimentary },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Discount by">
            <SelectField value={terms.by} disabled={terms.complimentary} onChange={(e) => set({ by: e.target.value as DiscountTerms['by'], value: 0 })}>
              <option value="FIXED">Fixed amount</option>
              <option value="PERCENT">Percentage</option>
            </SelectField>
          </Field>
          <Field label="Discount value" error={tooMuch ? (percent ? 'Enter 100% or less' : `Enter ${formatINR(originalMinor / 100)} or less`) : undefined}>
            <NumberInput
              blankZero
              value={terms.complimentary ? 0 : terms.value}
              disabled={terms.complimentary}
              onChange={(value) => set({ value: Math.round(value * 100) / 100 })}
              placeholder="0"
              icon={<span aria-hidden="true">{percent ? '%' : '₹'}</span>}
            />
          </Field>
        </div>
        <Checkbox
          label="Mark complimentary"
          description="The stay is free, also if its dates or rooms change"
          checked={terms.complimentary}
          onChange={(e) => set({ complimentary: e.target.checked })}
        />
        <Field label="Notes">
          <TextArea rows={2} maxLength={500} value={terms.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Reason for the discount" />
        </Field>
        <dl className="pms-panel pms-panel-sunken flex flex-col gap-2">
          <Line label={terms.basis === 'GROSS' ? 'Total with GST' : 'Original amount'}>{formatINR(originalMinor / 100)}</Line>
          <Line label="Discount before GST">{tooMuch ? '—' : formatINR(discountMinor / 100)}</Line>
          <Line label="New total with GST" strong>{tooMuch ? '—' : formatINR(totalWith(discountMinor) / 100)}</Line>
        </dl>
      </div>
    </Modal>
  );
}
