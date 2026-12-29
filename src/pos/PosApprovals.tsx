import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Button, TextField } from '../shared/components/ui/primitives';
import { useAuth } from '../shared/features/auth/AuthContext';
import { useKept } from '../shared/navigation/address';
import { posApi } from '../shared/services/posApi';
import { formatCurrency } from '../shared/utils/currency';
import { showDateTime, todayIso } from '../shared/utils/date';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { PosPage } from './PosPage';
import { useOnDay } from './useOnDay';
import { EmptyNote, OpsEmpty } from '../shared/components/ui/ops';

/** The PIN a manager types at someone else's screen. */
function PinCard() {
  const { hasPin, setPin } = usePos();
  const [value, setValue] = useState('');
  return (
    <Card>
      <CardTitle title="Your approval PIN" />
      <p className="text-label text-ink-secondary">
        {hasPin ? 'Set. Type a new one to change it.' : 'Set one to approve voids, discounts and refunds at any screen.'}
      </p>
      <div className="mt-1 flex items-end gap-2">
        <Field label="PIN, 4 to 6 digits">
          <TextField type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button
          variant="secondary"
          disabled={!/^\d{4,6}$/.test(value)}
          onClick={() =>
            void setPin(value).then((done) => {
              if (!done) return;
              setValue('');
              toast('PIN saved', { tone: 'success' });
            })
          }
        >
          Save PIN
        </Button>
      </div>
    </Card>
  );
}

export function PosApprovalsPage() {
  const { me } = useAuth();
  const { approvals, decide, closeDay, reopenDay } = usePos();
  const propertyId = me?.activePropertyId ?? '';
  /** Empty for today, so a screen left open moves on at midnight. */
  const [date, setDate] = useKept('day', '');
  const read = useCallback((on: string) => posApi.day.view(propertyId, on), [propertyId]);
  const day = useOnDay(date, approvals, read);
  const [reason, setReason] = useState('');
  const waiting = approvals.filter((entry) => entry.status === 'waiting');
  const decided = approvals.filter((entry) => entry.status !== 'waiting');
  const checks = day
    ? [
        { done: day.openOrders === 0, label: day.openOrders === 0 ? 'Every bill is settled' : day.openOrders === 1 ? '1 order is not settled' : `${day.openOrders} orders are not settled` },
        { done: day.openShifts === 0, label: day.openShifts ? 'A shift is still open' : 'No shift is open' },
        { done: day.waiting === 0, label: day.waiting ? day.waiting === 1 ? '1 request is waiting' : `${day.waiting} requests are waiting` : 'No request is waiting' },
      ]
    : [];

  return (
    <PosPage title="Approvals and day close" subtitle="Answer the floor, then close the day">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Card>
            <CardTitle title="Waiting for you" />
            {waiting.length === 0 ? (
              <OpsEmpty icon={Lucide.BadgeCheck} title="Nothing to approve" hint="Requests from the floor show here" />
            ) : (
              <ul className="pms-rows">
                {waiting.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 text-label">
                    <span>
                      <span className="block font-medium text-ink">{entry.label}</span>
                      <span className="text-ink-secondary">
                        {entry.reason} · asked by {entry.by}
                      </span>
                    </span>
                    <span className="flex gap-2">
                      <Button variant="secondary" icon={<Lucide.Check size={16} />} onClick={() => void decide(entry.id, true)}>
                        Approve
                      </Button>
                      <Button variant="secondary" icon={<Lucide.X size={16} />} onClick={() => void decide(entry.id, false)}>
                        Refuse
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {decided.length > 0 && (
              <ul className="mt-2 border-t border-hairline pt-2">
                {decided.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-2 py-1 text-label text-ink-secondary">
                    <span>
                      {entry.label} · {entry.reason}
                      {entry.decidedBy && ` · ${entry.decidedBy}`}
                    </span>
                    <Badge tone={entry.status === 'approved' ? 'success' : 'neutral'}>
                      {entry.status === 'approved' ? 'Approved' : 'Refused'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <PinCard />
        </div>
        <Card>
          <CardTitle
            title="Close the day"
            action={
              <TextField
                type="date"
                aria-label="Day to close"
                className="!w-40"
                value={date || todayIso()}
                max={todayIso()}
                onChange={(e) => {
                  setDate(e.target.value === todayIso() ? '' : e.target.value);
                  setReason('');
                }}
              />
            }
          />
          {!day && <EmptyNote>Loading…</EmptyNote>}
          {!day || day.closed ? null : (
            <ul className="mb-2 flex flex-col gap-2 border-b border-hairline pb-2 text-label">
              {checks.map((check) => (
                <li key={check.label} className="flex items-center gap-2 text-ink">
                  {check.done ? <Lucide.CircleCheck size={16} className="text-success-text" /> : <Lucide.CircleAlert size={16} className="text-warning-text" />}
                  {check.label}
                </li>
              ))}
            </ul>
          )}
          {day && (
            <>
              <div className="flex flex-col gap-1 text-label text-ink-secondary">
                {([['Cash', day.totals.cash], ['Card', day.totals.card], ['UPI', day.totals.upi], ['Room', day.totals.room]] as const).map(([label, value]) => (
                  <p key={label} className="flex justify-between">
                    <span>{label}</span>
                    <span className="tnum">{formatCurrency(Number(value))}</span>
                  </p>
                ))}
                <p className="flex justify-between text-title font-semibold text-ink">
                  <span>{date ? 'Sales that day, after refunds' : 'Sales today, after refunds'}</span>
                  <span className="tnum">{formatCurrency(Number(day.totals.sales))}</span>
                </p>
              </div>
              {day.closed ? (
                <div className="mt-2 flex flex-col gap-2">
                  <p role="status" className="text-label font-semibold text-success-text">
                    Day closed on {showDateTime(day.closed.at)} by {day.closed.by}.{date ? '' : ' No new orders or shifts until it is re-opened.'}
                  </p>
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label="Why re-open">
                      <TextField value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <Button variant="secondary" disabled={!reason.trim()} onClick={() => void reopenDay(day.date, reason.trim()).then((done) => done && setReason(''))}>
                      Re-open the day
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="primary" className="mt-2 w-full" disabled={checks.some((check) => !check.done)} onClick={() => void closeDay(day.date)}>
                  Close the day
                </Button>
              )}
            </>
          )}
        </Card>
      </div>
    </PosPage>
  );
}
