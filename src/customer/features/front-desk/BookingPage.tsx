import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { PageTabs } from '../../../shared/components/ui/PageTabs';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavTarget } from '../../../shared/config/navigation';
import { deskApi, type Booking } from '../../../shared/services/deskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { CloseBookingDialog } from '../reservations/CloseBookingDialog';
import { GuestActivityLog } from '../reservations/new-reservation/GuestActivityLog';
import { StayStepButton, UndoStepButton } from '../reservations/StayStepControls';
import { StepNotice } from '../reservations/StayStepParts';
import { ChooseRoomFor } from './ChooseRoomPanel';
import { ChangeDatesDialog, ChangeTypeDialog, ComingLateDialog, ConfirmBookingDialog, MoreTimeDialog, NotesDialog, PaymentDialog } from './DeskDialogs';
import { ChangeStayDialog } from './ChangeStayDialog';
import { GuaranteeTag, Line, StatusTag } from './DeskParts';
import { day, freeUntil, guestsText, hotelToday, needsRoom, planText, plural, roomText, rupees, stayBooking, stayText, when } from './deskText';
import { printRegistrationCard } from './registrationCard';
import { IdRecords, InvoicesCard } from './StayPapers';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { useAddress, useKept } from '../../../shared/navigation/address';

type Tab = 'overview' | 'guests' | 'bill' | 'history';
type What = 'confirm' | 'time' | 'pay' | 'dates' | 'stay' | 'type' | 'notes' | 'late' | 'room' | 'cancel' | 'no-show';

const PROGRESS = ['Booked', 'Ready for arrival', 'In house', 'Checked out'];
const progressOf = (row: Booking): number =>
  row.status === 'CHECKED_OUT' ? 3 : row.status === 'CHECKED_IN' ? 2 : row.status !== 'CONFIRMED' ? (['DRAFT', 'QUOTE', 'WAITLIST'].includes(row.status) ? -1 : 0) : !needsRoom(row) && Number(row.advanceDue ?? 0) <= Number(row.paid) ? 1 : 0;

/** One booking: what it is, what comes next, and everything that can still be done with it. */
export function BookingPage({ id, go }: { id: string; go: (target: NavTarget) => void }) {
  const booking = useApiResource(() => deskApi.get(id), [id]);
  const { back } = useAddress();
  if (!booking.data) {
    return (
      <div className="pms-page">
        <PageHeader title="Booking" action={<><Button variant="secondary" onClick={() => back('/front-desk')} icon={<Lucide.ArrowLeft size={16} />}>Back</Button></>} />
        {booking.error ? <StepNotice tone="danger" text={booking.error} /> : <PanelLoadState label="Reading the booking" lines={6} />}
      </div>
    );
  }
  return <Loaded row={booking.data} refresh={booking.refresh} go={go} />;
}

function Loaded({ row, refresh, go }: { row: Booking; refresh: () => void; go: (target: NavTarget) => void }) {
  const { can } = useAuth();
  const { back } = useAddress();
  const [tab, setTab] = useKept<Tab>('tab', 'overview');
  const [asking, setAsking] = useState<What | null>(null);
  const [lineId, setLineId] = useState<string | undefined>();
  const edit = can('reservation.update');
  const pay = can('payment.record');
  const early = ['DRAFT', 'QUOTE', 'WAITLIST'].includes(row.status);
  const before = early || row.status === 'CONFIRMED';
  const open = before || row.status === 'CHECKED_IN';
  const keepsRoom = row.status === 'DRAFT' || row.status === 'CONFIRMED';
  const arrived = row.checkIn <= hotelToday();
  const advanceOpen = Math.max(0, Number(row.advanceDue ?? 0) - Number(row.paid));
  const ask = (what: What) => setAsking(what);
  const close = () => setAsking(null);

  const nextStep = () => {
    if (early) return edit ? <Button variant="primary" onClick={() => ask('confirm')}>{row.status === 'QUOTE' ? 'Make booking' : row.status === 'WAITLIST' ? 'Book now' : 'Confirm booking'}</Button> : null;
    if (row.status === 'CHECKED_IN' || (row.status === 'CONFIRMED' && arrived && !needsRoom(row))) return <StayStepButton booking={stayBooking(row)} onDone={refresh} />;
    if (row.status !== 'CONFIRMED') return null;
    if (advanceOpen > 0 && pay && !arrived) return <Button variant="primary" onClick={() => ask('pay')}>Take the advance</Button>;
    return needsRoom(row) && edit ? <Button variant="primary" onClick={() => { setLineId(undefined); ask('room'); }}>Choose a room</Button> : null;
  };

  const actions: Array<{ label: string; icon: Lucide.LucideIcon; show: boolean; run: () => void; danger?: boolean }> = [
    { label: 'Change the stay', icon: Lucide.CalendarClock, show: row.status === 'CHECKED_IN' && edit, run: () => ask('stay') },
    { label: 'Change dates', icon: Lucide.CalendarClock, show: before && edit, run: () => ask('dates') },
    { label: 'Change room type', icon: Lucide.Layers, show: before && edit && can('reservation.create'), run: () => ask('type') },
    { label: 'Add a room or guest', icon: Lucide.UserPlus, show: keepsRoom && edit, run: () => go({ view: 'new-reservation', focusId: row.id }) },
    { label: 'Take payment', icon: Lucide.Wallet, show: (keepsRoom || row.status === 'CHECKED_IN') && pay && Number(row.balance) > 0, run: () => ask('pay') },
    { label: row.releaseAt ? 'Give more time' : 'Set an end time', icon: Lucide.Hourglass, show: row.status === 'DRAFT' && edit, run: () => ask('time') },
    { label: 'Coming late', icon: Lucide.Clock, show: row.status === 'CONFIRMED' && row.releaseAt !== null && edit, run: () => ask('late') },
    { label: 'Print registration card', icon: Lucide.Printer, show: row.status === 'CONFIRMED' || row.status === 'CHECKED_IN', run: () => printRegistrationCard(row) },
    { label: 'Mark no-show', icon: Lucide.UserX, show: row.status === 'CONFIRMED' && arrived && can('reservation.cancel'), run: () => ask('no-show'), danger: true },
    { label: row.status === 'DRAFT' ? 'Release the hold' : early ? 'Drop it' : 'Cancel booking', icon: Lucide.CircleX, show: before && can('reservation.cancel'), run: () => ask('cancel'), danger: true },
  ];
  const at = progressOf(row);
  const ended = row.status === 'CANCELLED' || row.status === 'NO_SHOW';
  const shown = actions.filter((action) => action.show);
  const hasSide = shown.length > 0 || row.status === 'CONFIRMED';

  return (
    <div className="pms-page">
      <PageHeader title={row.guestName} subtitle={<span className="flex flex-wrap items-center gap-2"><span>{row.bookingCode}</span><StatusTag status={row.status} /><GuaranteeTag row={row} />{row.releaseAt && !row.closing ? <Badge tone="warning">{row.status === 'QUOTE' ? 'Good until' : 'Room kept until'} {when(row.releaseAt)}</Badge> : null}</span>} action={<>
        <Button variant="secondary" onClick={() => back('/front-desk')} icon={<Lucide.ArrowLeft size={16} />}>Back</Button>
        <UndoStepButton booking={stayBooking(row)} onDone={refresh} />
        {nextStep()}
      </>} />

      {row.closing ? <StepNotice tone="warning" text={`${row.closing.reason ?? 'No reason was given'}. ${Number(row.closing.charge) > 0 ? `Charge ${rupees(Number(row.closing.charge) + Number(row.closing.tax))} with GST` : 'Free of charge'}${row.closing.by ? ` · ${row.closing.by}` : ''} · ${when(row.closing.at)}`} /> : ended ? null : (
        <ol className="grid grid-cols-4 gap-3" aria-label="Progress">
          {PROGRESS.map((name, index) => (
            <li key={name} aria-current={index === at ? 'step' : undefined} className="min-w-0">
              <span className={`block h-1 rounded-full ${index <= at ? 'bg-primary' : 'bg-hairline'}`} />
              <span className={`mt-1 block text-label ${index === at ? 'font-semibold text-ink' : 'text-ink-secondary'}`}>{name}</span>
            </li>
          ))}
        </ol>
      )}

      <PageTabs<Tab>
        label="Booking sections" idPrefix="booking" panelId="booking-panel" active={tab} onChange={setTab}
        tabs={[{ id: 'overview', label: 'Overview' }, { id: 'guests', label: 'Guests' }, { id: 'bill', label: 'Bill and payments' }, { id: 'history', label: 'History' }]}
      />

      <div className={`pms-fill grid gap-3 ${hasSide ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
        <div id="booking-panel" role="tabpanel" aria-labelledby={`booking-tab-${tab}`} className="flex min-w-0 flex-col gap-3">
          {tab === 'overview' ? <Overview row={row} edit={edit && open} canChoose={edit && keepsRoom} onNotes={() => ask('notes')} onRoom={(line) => { setLineId(line); ask('room'); }} />
            : tab === 'guests' ? <><Guests row={row} />{!early && can('stay.check-in') ? <IdRecords reservationId={row.id} version={row.version} /> : null}</>
              : tab === 'bill' ? <><Bill row={row} go={go} mayOpen={can('folio.read')} />{can('folio.read') && !early ? <InvoicesCard reservationId={row.id} bookingCode={row.bookingCode} version={row.version} /> : null}</>
                : can('guest.read') ? <GuestActivityLog guestId={row.guestId} booking={{ id: row.id, code: row.bookingCode, status: `${row.status} ${row.version}` }} /> : <Card><EmptyNote>You may not see the history</EmptyNote></Card>}
        </div>
        {hasSide ? <div className="flex min-w-0 flex-col gap-3">
          {shown.length > 0 ? (
            <Card>
              <CardTitle title="Change this booking" />
              <div className="flex flex-col gap-2">
                {shown.map(({ label, icon: Icon, run, danger }) => (
                  <Button key={label} variant="secondary" className={`w-full !justify-start ${danger ? '!text-danger-text' : ''}`} icon={<Icon size={16} aria-hidden="true" />} onClick={run}>{label}</Button>
                ))}
              </div>
            </Card>
          ) : null}
          {row.status === 'CONFIRMED' ? <BeforeArrival row={row} advanceOpen={advanceOpen} /> : null}
        </div> : null}
      </div>

      {asking === 'confirm' ? <ConfirmBookingDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'time' ? <MoreTimeDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'pay' ? <PaymentDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'dates' ? <ChangeDatesDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'stay' ? <ChangeStayDialog row={row} onDone={refresh} onClose={close} onPay={pay ? () => ask('pay') : undefined} /> : null}
      {asking === 'type' ? <ChangeTypeDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'notes' ? <NotesDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'late' ? <ComingLateDialog row={row} onDone={refresh} onClose={close} /> : null}
      {asking === 'room' ? <ChooseRoomFor booking={row} lineId={lineId} onDone={refresh} onClose={close} /> : null}
      {asking === 'cancel' || asking === 'no-show' ? <CloseBookingDialog kind={asking} booking={stayBooking(row)} onDone={refresh} onClose={close} /> : null}
    </div>
  );
}

function BeforeArrival({ row, advanceOpen }: { row: Booking; advanceOpen: number }) {
  const paidUp = Number(row.paid) > 0 && Number(row.balance) <= 0;
  const items = [
    { done: paidUp || (advanceOpen === 0 && row.guarantee !== 'NONE' && row.guarantee !== null), text: paidUp ? 'Paid in full' : advanceOpen > 0 ? `${rupees(advanceOpen)} advance is open` : row.guarantee && row.guarantee !== 'NONE' ? 'The booking is guaranteed' : 'No guarantee yet' },
    { done: !needsRoom(row), text: needsRoom(row) ? 'No room chosen yet' : `Room ${roomText(row).main} is chosen` },
    { done: !!row.checkInTime, text: row.checkInTime ? `Comes at about ${row.checkInTime}` : 'Arrival time is not known' },
    { done: !!row.guestPhone, text: row.guestPhone ? `Phone ${row.guestPhone}` : 'No phone number' },
  ];
  return (
    <Card>
      <CardTitle title="Before arrival" />
      <ul className="flex flex-col gap-2">
        {items.map(({ done, text }) => (
          <li key={text} className="flex items-start gap-2 text-body text-ink">
            {done ? <Lucide.CircleCheck size={16} className="mt-0.5 flex-none text-success-text" aria-label="Done" /> : <Lucide.CircleDashed size={16} className="mt-0.5 flex-none text-warning-text" aria-label="Open" />}{text}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Overview({ row, edit, canChoose, onNotes, onRoom }: { row: Booking; edit: boolean; canChoose: boolean; onNotes: () => void; onRoom: (lineId: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <Card>
          <CardTitle title="Stay" />
          <dl className="flex flex-col gap-2">
            <Line label="Dates">{stayText(row)}</Line>
            <Line label="Guests">{guestsText(row)}</Line>
            <Line label="Price">{planText(row)}, {rupees(row.rooms[0]?.nightlyRate ?? 0)} a night</Line>
            <Line label="Booked through">{[row.bookingSource, row.bookingMode].filter(Boolean).join(', ')}{row.referenceId ? ` · ${row.referenceId}` : ''}</Line>
            {row.visitReason ? <Line label="Reason for the visit">{row.visitReason}</Line> : null}
          </dl>
          <ul className="pms-rows mt-2 border-t border-hairline pt-2">
            {row.rooms.map((line) => (
              <li key={line.id} className="flex flex-wrap items-center gap-2 text-body">
                <span className="min-w-0 flex-1 text-ink">{line.roomNumber && line.roomChosen ? <RoomTag>{line.roomNumber}</RoomTag> : <strong>No room yet ·</strong>} {line.roomCategory ?? 'Room'} · {guestsText(line)}{line.roomLocked ? <span className="ml-2 inline-flex items-center gap-1 text-label text-ink-secondary"><Lucide.Lock size={14} aria-hidden="true" />Promised</span> : null}</span>
                {canChoose ? <Button variant="secondary" onClick={() => onRoom(line.id)}>{line.roomChosen ? 'Change room' : 'Choose a room'}</Button> : null}
              </li>
            ))}
          </ul>
        </Card>
        {row.terms ? (
          <Card>
            <CardTitle title="If plans change" subtitle="The rule this booking was sold with" />
            <dl className="flex flex-col gap-2">
              {freeUntil(row.terms) ? <Line label="Free to cancel until">{freeUntil(row.terms)}</Line> : null}
              <Line label={freeUntil(row.terms) ? 'After that' : 'Cancelling costs'}>{row.terms.late}</Line>
              <Line label="Does not arrive">{row.terms.noShow}</Line>
              {row.terms.told ? <Line label="The guest was told">{when(row.terms.told.at)}, {row.terms.told.by}</Line> : null}
            </dl>
          </Card>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Card>
          <CardTitle title="Money" />
          <Money row={row} />
        </Card>
        <Card>
          <CardTitle title="Requests and notes" action={edit ? <Button variant="secondary" onClick={onNotes}>Edit</Button> : undefined} />
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-label font-medium text-ink-secondary">Guest asks for</dt><dd className="whitespace-pre-wrap break-words text-body text-ink">{row.specialRequests || 'Nothing special'}</dd></div>
            <div><dt className="text-label font-medium text-ink-secondary">Staff only</dt><dd className="whitespace-pre-wrap break-words text-body text-ink">{row.internalNotes || 'No note'}</dd></div>
          </dl>
        </Card>
      </div>
    </div>
  );
}

function Money({ row }: { row: Booking }) {
  const back = Number(row.balance) < 0;
  return (
    <dl className="flex flex-col gap-2">
      <Line label="Total with GST">{rupees(row.totalAmount)}</Line>
      <Line label="Paid">{rupees(row.paid)}</Line>
      {Number(row.advanceDue ?? 0) > Number(row.paid) ? <Line label={`Advance due${row.advanceDueBy ? ` by ${when(row.advanceDueBy)}` : ''}`}>{rupees(Number(row.advanceDue) - Number(row.paid))}</Line> : null}
      <div className="border-t border-hairline pt-2"><Line label={back ? 'To pay back to the guest' : 'Left to pay'} strong>{rupees(Math.abs(Number(row.balance)))}</Line></div>
      {row.billToCompany || row.companyName ? <Line label="Company">{row.companyName ?? 'Not named'}{row.companyGst ? ` · GST ${row.companyGst}` : ''}</Line> : null}
    </dl>
  );
}

function Guests({ row }: { row: Booking }) {
  return (
    <Card>
      <CardTitle title="Guests" subtitle="ID details are asked for at check-in" />
      <dl className="flex flex-col gap-2">
        <Line label="Main guest">{row.guestName}</Line>
        <Line label="Mobile">{row.guestPhone ? <a className="hover:underline" href={`tel:${row.guestPhone}`}>{row.guestPhone}</a> : 'Not known'}</Line>
        <Line label="Email">{row.guestEmail ?? 'Not known'}</Line>
        <Line label="Nationality">{row.guestNationality ?? 'Not known'}</Line>
        {row.bookerName ? <Line label="Booked by">{row.bookerName}</Line> : null}
      </dl>
      <ul className="pms-rows mt-3 border-t border-hairline pt-3">
        {row.rooms.map((line) => (
          <li key={line.id} className="text-body">
            <p className="font-medium text-ink">{line.roomNumber && line.roomChosen ? <RoomTag className="mr-1">{line.roomNumber}</RoomTag> : `${line.roomCategory ?? 'Room'} · `}{guestsText(line)}</p>
            <p className="break-words text-label text-ink-secondary">{line.occupants.map((person) => person.name).filter(Boolean).join(', ') || 'No other names yet'}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Bill({ row, go, mayOpen }: { row: Booking; go: (target: NavTarget) => void; mayOpen: boolean }) {
  const amount = (value: string) => Number(value) !== 0;
  return (
    <>
      <Card>
        <CardTitle title="Bill" action={mayOpen && !['QUOTE', 'WAITLIST'].includes(row.status) ? <Button variant="secondary" onClick={() => go({ view: 'folios' })}>Open folios</Button> : undefined} />
        <dl className="flex flex-col gap-2">
          <Line label={`Rooms, ${plural(row.rooms.length, 'room')}`}>{rupees(row.roomTotal)}</Line>
          {amount(row.extrasTotal) ? <Line label="Extras">{rupees(row.extrasTotal)}</Line> : null}
          {amount(row.folioCharges ?? '0') ? <Line label="Charges on the folio, GST included">{rupees(row.folioCharges!)}</Line> : null}
          {amount(row.discountAmount) ? <Line label="Discount">−{rupees(row.discountAmount)}</Line> : null}
          <Line label="GST in the total">{rupees(row.taxTotal)}</Line>
        </dl>
        <div className="mt-1 border-t border-hairline pt-2"><Money row={row} /></div>
      </Card>
      <Card>
        <CardTitle title="Payments" />
        {row.advancePayments.length === 0 ? <EmptyNote>Nothing is paid yet</EmptyNote> : (
          <ul className="pms-rows">
            {row.advancePayments.map((payment, index) => (
              <li key={index} className="flex items-center justify-between gap-2 py-2 text-body">
                <span className="min-w-0 text-ink">{payment.method}{payment.reference ? ` · ${payment.reference}` : ''}<span className="block text-label text-ink-secondary">{payment.recordedAt ? when(payment.recordedAt) : day(row.checkIn)}</span></span>
                <span className="tnum font-medium text-ink">{rupees(payment.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
