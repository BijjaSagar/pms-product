import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { PanelLoadState } from '../../../shared/components/feedback/Skeleton';
import { Badge, Card } from '../../../shared/components/ui/display';
import { Field } from '../../../shared/components/ui/controls';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import type { NavTarget } from '../../../shared/config/navigation';
import { stayApi, type FormThreeGuest } from '../../../shared/services/stayApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';
import { StepNotice } from '../reservations/StayStepParts';
import { Line } from './DeskParts';
import { useDeskChange, useNow } from './deskHooks';
import { day, plural, timeLeft, when } from './deskText';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { showDate } from '../../../shared/utils/date';
import { EmptyNote } from '../../../shared/components/ui/ops';

/** Guests from abroad, who must be reported to the FRRO within 24 hours of arrival. */
export function FormThreePage({ go }: { go: (target: NavTarget) => void }) {
  const list = useApiResource(() => stayApi.formThree(), []);
  const now = useNow();
  const [sending, setSending] = useState<FormThreeGuest | null>(null);
  const open = (list.data ?? []).filter((guest) => !guest.sent);
  const sent = (list.data ?? []).filter((guest) => guest.sent);
  return (
    <div className="pms-page">
      <PageHeader title="Form III" subtitle={list.data ? (open.length === 0 ? 'Every guest from abroad is reported' : `${plural(open.length, 'guest')} to report to the FRRO`) : 'Guests from abroad'} />
      <StepNotice tone="info" text="Fill in the form on the FRRO website with the details below, then mark the guest as sent here. This list does not send anything by itself." />
      {!list.data ? (list.error ? <StepNotice tone="danger" text={list.error} /> : <PanelLoadState label="Reading the list" />) : (
        <>
          {open.length === 0 ? <Card><EmptyNote>Nobody has to be reported now</EmptyNote></Card> : open.map((guest) => <GuestCard key={guest.id} guest={guest} now={now} go={go} onSend={() => setSending(guest)} />)}
          {sent.length > 0 ? (
            <Card>
              <h2 className="text-title font-semibold text-ink">Sent in the last 7 days</h2>
              <ul className="pms-rows">
                {sent.map((guest) => <li key={guest.id} className=" text-body text-ink"><strong>{guest.fullName}</strong> · {guest.nationality}<span className="block text-label text-ink-secondary">{when(guest.sent!.at)}, {guest.sent!.by}{guest.sent!.reference ? ` · ${guest.sent!.reference}` : ''}</span></li>)}
              </ul>
            </Card>
          ) : null}
        </>
      )}
      {sending ? <SentDialog guest={sending} onDone={list.refresh} onClose={() => setSending(null)} /> : null}
    </div>
  );
}

function GuestCard({ guest, now, go, onSend }: { guest: FormThreeGuest; now: number; go: (target: NavTarget) => void; onSend: () => void }) {
  const { can } = useAuth();
  const [numbers, setNumbers] = useState<{ idNumber: string | null; visaNumber: string | null } | null>(null);
  const { busy, error, run } = useDeskChange();
  const late = Date.parse(guest.dueBy) < now;
  const date = (iso: string | null) => (iso ? showDate(iso) : 'Not known');
  const details: Array<[string, string]> = [
    ['Date of birth', date(guest.dob)], ['Gender', guest.gender ?? 'Not known'], ['Nationality', guest.nationality ?? 'Not known'], ['Home address', guest.address ?? 'Not known'], ['Mobile', guest.phone ?? 'Not known'],
    [guest.idType ?? 'ID', numbers?.idNumber ?? (guest.idLast4 ? `ending in ${guest.idLast4}` : 'Not known')], ['ID valid until', date(guest.idExpires)],
    ...(guest.idType === 'OCI card' ? [] : [['Visa', numbers?.visaNumber ?? (guest.visaLast4 ? `ending in ${guest.visaLast4}` : 'Not known')], ['Visa valid until', date(guest.visaExpires)]] as Array<[string, string]>),
    ['Arrived in India', date(guest.arrivedIndiaOn)], ['Coming from', guest.comingFrom ?? 'Not known'], ['Going to', guest.goingTo ?? 'Not known'], ['Reason', guest.visitReason ?? 'Not known'], ['Arrived at the hotel', when(guest.arrivedAt)],
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <Button variant="bare" className="cursor-pointer text-left text-title font-semibold text-ink hover:underline" onClick={() => go({ view: 'new-reservation', focusId: guest.reservationId, mode: 'view' })}>{guest.fullName}</Button>
          <p className="text-label text-ink-secondary">{guest.bookingCode}{guest.rooms.length > 0 ? ` · Room ${guest.rooms.join(', ')}` : ''}</p>
        </div>
        <Badge tone={late ? 'danger' : 'warning'}>{late ? `Late since ${when(guest.dueBy)}` : timeLeft(guest.dueBy, now)}</Badge>
        {can('guest.id') && !numbers ? <Button variant="secondary" type="button" disabled={busy} icon={<Lucide.Eye size={16} aria-hidden="true" />} onClick={() => void run(async () => setNumbers(await stayApi.formThreeNumbers(guest.id)))}>Show full numbers</Button> : null}
        <Button variant="primary" type="button" onClick={onSend}>Mark as sent</Button>
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-2 border-t border-hairline pt-2 sm:grid-cols-2">{details.map(([label, value]) => <Line key={label} label={label}>{value}</Line>)}</dl>
      {error ? <div className="mt-2"><StepNotice tone="danger" text={error} /></div> : null}
    </Card>
  );
}

function SentDialog({ guest, onDone, onClose }: { guest: FormThreeGuest; onDone: () => void; onClose: () => void }) {
  const [reference, setReference] = useState('');
  const { busy, error, run } = useDeskChange();
  const save = () => run(async () => {
    await stayApi.formThreeSent(guest.id, reference.trim());
    toast.success('Marked as sent', { detail: guest.fullName });
    onClose();
    onDone();
  });
  return (
    <Modal
      open onClose={busy ? () => undefined : onClose} title={`Form III of ${guest.fullName} is sent?`} subtitle={`Arrived ${day(guest.arrivedAt.slice(0, 10))}`}
      footer={<><Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="primary" type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Mark as sent'}</Button></>}
    >
      <div className="flex flex-col gap-2">
        <Field label="Number from the FRRO website" hint="Optional, but it proves the form was sent"><TextField maxLength={60} value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
        {error ? <StepNotice tone="danger" text={error} /> : null}
      </div>
    </Modal>
  );
}
