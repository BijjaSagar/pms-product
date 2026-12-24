import { useState } from 'react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, FieldLabel, SelectField, TextArea } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { PAYMENT_METHODS, REFUND_LATER } from './stayStep';

/** One line that says what stands in the way, or which rule applies. */
export function StepNotice({ tone, text }: { tone: 'danger' | 'warning' | 'info'; text: string }) {
  const look = {
    danger: 'border-danger-border bg-danger-bg text-danger-text',
    warning: 'border-warning-border bg-warning-bg text-warning-text',
    info: 'border-info-border bg-info-bg text-info-text',
  }[tone];
  return <p role={tone === 'danger' ? 'alert' : undefined} className={`rounded-xl border px-3 py-2 text-body ${look}`}>{text}</p>;
}

/** How money goes back to the guest. Without the right to refund, someone else does it from the folio. */
export function RefundField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { can } = useAuth();
  if (!can('payment.refund')) return <StepNotice tone="info" text="Someone who may refund pays this back from the folio." />;
  return (
    <div>
      <FieldLabel htmlFor="refund-by">Pay back by</FieldLabel>
      <SelectField id="refund-by" className="w-full" value={value} onChange={(e) => onChange(e.target.value)}>
        {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
        <option value={REFUND_LATER}>Later, from the folio</option>
      </SelectField>
    </div>
  );
}

/** Asks for the reason a manager gives to go past a rule, such as a price below the limit. */
export function AllowWithReasonDialog({ problem, onAllow, onClose }: { problem: string; onAllow: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal
      open
      onClose={onClose}
      title="Allow this booking?"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>Go back</Button>
          <Button variant="primary" type="button" disabled={reason.trim().length < 3} onClick={() => onAllow(reason.trim())}>Allow and save</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <StepNotice tone="warning" text={problem} />
        <div>
          <FieldLabel htmlFor="allow-reason">Why is it allowed?</FieldLabel>
          <TextArea id="allow-reason" rows={2} autoFocus maxLength={450} className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
