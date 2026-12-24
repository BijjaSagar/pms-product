import * as Lucide from 'lucide-react';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { Field } from '../../../../shared/components/ui/controls';
import { TextField } from '../../../../shared/components/ui/primitives';
import { useAuth } from '../../../../shared/features/auth/AuthContext';
import type { Guarantee } from '../../../../shared/services/deskApi';
import { StepNotice } from '../../reservations/StayStepParts';
import { guaranteeOptions, isChannel } from '../deskGuarantee';
import { ChoiceCards, Line, PaymentFields } from '../DeskParts';
import { freeUntil, rupees } from '../deskText';
import { paymentOf, type BookingDraft, type Pricing } from './draft';

export function StepPayment({ draft, set, pricing, releaseTime }: { draft: BookingDraft; set: (changes: Partial<BookingDraft>) => void; pricing: Pricing; releaseTime: string }) {
  const { can } = useAuth();
  const payment = paymentOf(draft, pricing);
  const { terms } = pricing.offer;
  const short = Number(payment.amount) > 0 && Number(payment.amount) < pricing.advance - 0.005;
  const choose = (guarantee: Guarantee) => set({
    guarantee,
    // The company that guarantees the stay pays the room, unless the guest step said who pays what.
    ...(guarantee === 'COMPANY' && !draft.forOther ? { roomBillTo: 'To Company' } : guarantee !== 'COMPANY' && !draft.forOther ? { roomBillTo: 'To Guest' } : {}),
  });
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <ChoiceCards<Guarantee | ''>
          legend="How is the hotel sure of its money?" name="guarantee" value={draft.guarantee ?? ''} onChange={(value) => value && choose(value)}
          options={guaranteeOptions(pricing.advance, pricing.offer.advanceText, releaseTime, isChannel(draft.source), can('payment.record'))}
        />
      </Card>
      {draft.guarantee === 'ADVANCE' ? (
        <Card>
          <CardTitle icon={Lucide.Wallet} title="Advance due now" subtitle={`Rule: ${pricing.offer.advanceText}`} />
          <PaymentFields value={payment} onChange={(value) => set({ payment: value })} hint={pricing.advance > 0 ? `The rule asks for ${rupees(pricing.advance)}` : undefined} />
          {short ? (
            <div className="mt-3 flex flex-col gap-3">
              <StepNotice tone={can('stay.override') ? 'warning' : 'danger'} text={`This is less than the rule asks for. ${can('stay.override') ? 'You can allow it with a reason.' : 'Only a manager can allow this.'}`} />
              {can('stay.override') ? <Field label="Why is a smaller advance allowed?" required><TextField maxLength={200} value={draft.shortReason} onChange={(e) => set({ shortReason: e.target.value })} /></Field> : null}
            </div>
          ) : null}
        </Card>
      ) : null}
      {draft.guarantee === 'COMPANY' ? (
        <Card>
          <CardTitle icon={Lucide.Building2} title="The company that pays" subtitle="The room goes on the company's bill" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company" required><TextField maxLength={150} value={draft.company} onChange={(e) => set({ company: e.target.value })} /></Field>
            <Field label="Company GST number"><TextField maxLength={30} value={draft.gst} onChange={(e) => set({ gst: e.target.value })} /></Field>
          </div>
        </Card>
      ) : null}
      {draft.guarantee === 'CHANNEL' ? (
        <Card><Field label="Booking number at the channel" required hint="The number the travel site or agent gave this booking"><TextField maxLength={100} value={draft.reference} onChange={(e) => set({ reference: e.target.value })} /></Field></Card>
      ) : null}
      {draft.guarantee === 'NONE' ? <StepNotice tone="warning" text={`The room is let go at ${releaseTime} on the arrival day if the guest has not come and has not told you they are late.`} /> : null}
      <Card>
        <CardTitle icon={Lucide.CalendarX2} title="If plans change" subtitle="This rule goes with the booking, also when the hotel changes its rules later" />
        <dl className="flex flex-col gap-2">
          {freeUntil(terms) ? <Line label="Free to cancel until">{freeUntil(terms)}</Line> : null}
          <Line label={freeUntil(terms) ? 'After that' : 'Cancelling costs'}>{terms.late}</Line>
          <Line label="Does not arrive">{terms.noShow}</Line>
        </dl>
      </Card>
    </div>
  );
}
