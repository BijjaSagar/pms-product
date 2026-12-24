import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../shared/components/ui/display';
import { Button, TextField } from '../shared/components/ui/primitives';
import { formatCurrency } from '../shared/utils/currency';
import { toast } from '../shared/utils/toast';
import { usePos } from './posContext';
import { clock } from './posData';
import { Empty, PosPage } from './PosPage';

/** The PIN a manager types at someone else's screen. */
function PinCard() {
  const { hasPin, setPin } = usePos();
  const [value, setValue] = useState('');
  return (
    <Card>
      <CardTitle title="Your approval PIN" icon={Lucide.KeyRound} />
      <p className="mt-3 text-label text-ink-secondary">
        {hasPin ? 'Set. Type a new one to change it.' : 'Set one to approve voids, discounts and refunds at any screen.'}
      </p>
      <div className="mt-2 flex items-end gap-2">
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
  const { approvals, decide, day, closeDay, reopenDay } = usePos();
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
    <PosPage icon={Lucide.BadgeCheck} title="Approvals & day close" subtitle="Answer the floor, then close the day">
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <CardTitle title="Waiting for you" icon={Lucide.BellRing} />
            {waiting.length === 0 ? (
              <div className="mt-3">
                <Empty icon={Lucide.BadgeCheck} title="Nothing to approve" hint="Requests from the floor show here." />
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-divider">
                {waiting.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-label">
                    <span>
                      <span className="block font-medium text-ink">{entry.label}</span>
                      <span className="text-ink-secondary">
                        {entry.reason} · asked by {entry.by}
                      </span>
                    </span>
                    <span className="flex gap-2">
                      <Button variant="success" onClick={() => void decide(entry.id, true)}>
                        Approve
                      </Button>
                      <Button variant="secondary" onClick={() => void decide(entry.id, false)}>
                        Refuse
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {decided.length > 0 && (
              <ul className="mt-3 border-t border-divider pt-2">
                {decided.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-2 py-1 text-label text-ink-secondary">
                    <span>
                      {entry.label} · {entry.reason}
                      {entry.decidedBy && ` · ${entry.decidedBy}`}
                    </span>
                    <Badge size="sm" tone={entry.status === 'approved' ? 'success' : 'neutral'}>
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
          <CardTitle title="Close the day" icon={Lucide.MoonStar} />
          <ul className="mt-3 flex flex-col gap-2 text-label">
            {!day?.closed &&
              checks.map((check) => (
                <li key={check.label} className="flex items-center gap-2 text-ink">
                  {check.done ? <Lucide.CircleCheck size={16} className="text-success-text" /> : <Lucide.CircleAlert size={16} className="text-warning-text" />}
                  {check.label}
                </li>
              ))}
          </ul>
          {day && (
            <>
              <div className="mt-3 flex flex-col gap-1 border-t border-divider pt-3 text-label text-ink-secondary">
                {([['Cash', day.totals.cash], ['Card', day.totals.card], ['UPI', day.totals.upi], ['Room', day.totals.room]] as const).map(([label, value]) => (
                  <p key={label} className="flex justify-between">
                    <span>{label}</span>
                    <span className="tnum">{formatCurrency(Number(value))}</span>
                  </p>
                ))}
                <p className="flex justify-between text-title font-semibold text-ink">
                  <span>Sales today, after refunds</span>
                  <span className="tnum">{formatCurrency(Number(day.totals.sales))}</span>
                </p>
              </div>
              {day.closed ? (
                <div className="mt-3 flex flex-col gap-2">
                  <p role="status" className="text-label font-semibold text-success-text">
                    Day closed at {clock(day.closed.at)} by {day.closed.by}. No new orders or shifts until it is re-opened.
                  </p>
                  <div className="flex items-end gap-2">
                    <Field label="Why re-open">
                      <TextField value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <Button variant="secondary" disabled={!reason.trim()} onClick={() => void reopenDay(reason.trim()).then((done) => done && setReason(''))}>
                      Re-open the day
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="primary" className="mt-3 w-full" disabled={checks.some((check) => !check.done)} onClick={() => void closeDay()}>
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
