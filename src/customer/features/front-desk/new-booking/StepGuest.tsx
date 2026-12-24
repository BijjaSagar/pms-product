import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { useAuth } from '../../../../shared/features/auth/AuthContext';
import { Card, CardTitle, Badge } from '../../../../shared/components/ui/display';
import { Field } from '../../../../shared/components/ui/controls';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { deskApi, type DeskGuest } from '../../../../shared/services/deskApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { StepNotice } from '../../reservations/StayStepParts';
import { plural } from '../deskText';
import type { BookingDraft } from './draft';

const REASONS = ['Holiday', 'Business', 'Wedding or event', 'Medical', 'Pilgrimage', 'Passing through', 'Other'];
const PAYERS = [{ value: 'To Guest', label: 'Guest' }, { value: 'To Company', label: 'Company' }];
const digits = (value: string | null) => (value ?? '').replace(/\D/g, '').slice(-10);

/** The value, once it has stayed the same for a moment. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), 300);
    return () => window.clearTimeout(timer);
  }, [value]);
  return settled;
}

export function StepGuest({ draft, set }: { draft: BookingDraft; set: (changes: Partial<BookingDraft>) => void }) {
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const wanted = useSettled(search.trim());
  const found = useApiResource(() => (wanted.length >= 2 ? deskApi.guests(wanted) : Promise.resolve([] as DeskGuest[])), [wanted]);
  // A new guest with the phone or email of someone the hotel knows is most likely that person.
  const phone = useSettled(draft.isNew ? digits(draft.phone) : '');
  const email = useSettled(draft.isNew ? draft.email.trim().toLowerCase() : '');
  const known = useApiResource(async () => {
    const lists = await Promise.all([phone.length >= 6 ? deskApi.guests(phone) : [], email.includes('@') ? deskApi.guests(email) : []]);
    return lists.flat().find((guest) => (phone.length >= 6 && digits(guest.phone) === phone) || (email !== '' && guest.email?.toLowerCase() === email)) ?? null;
  }, [phone, email]);

  const use = (guest: DeskGuest) => {
    setSearch('');
    set({ guest, isNew: false, name: guest.name, phone: guest.phone ?? '', email: guest.email ?? '', nationality: guest.nationality ?? 'Indian', ...(guest.companyName && !draft.company ? { company: guest.companyName } : {}) });
  };
  const addNew = () => {
    const isPhone = /^[\d+\s()-]+$/.test(search.trim()) && search.trim() !== '';
    const isEmail = search.includes('@');
    set({ guest: null, isNew: true, name: isPhone || isEmail ? '' : search.trim(), phone: isPhone ? search.trim() : '', email: isEmail ? search.trim() : '', nationality: 'Indian' });
    setSearch('');
  };
  const open = draft.guest !== null || draft.isNew;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardTitle icon={Lucide.UserSearch} title="Who is staying?" />
        {open ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">{draft.guest ? draft.guest.name : 'A new guest'}{draft.guest?.pastStays ? <Badge size="sm" tone="success">{plural(draft.guest.pastStays, 'past stay')}</Badge> : null}</p>
              {draft.guest?.preferences ? <p className="text-label text-ink-secondary">Likes: {draft.guest.preferences}</p> : null}
            </div>
            <Button variant="secondary" onClick={() => set({ guest: null, isNew: false })}>Choose someone else</Button>
          </div>
        ) : (
          <>
            <Field label="Search by phone, email or name">
              <TextField type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="For example 98765 43210" />
            </Field>
            {found.error ? <p role="alert" className="mt-2 text-label text-danger-text">{found.error}</p> : null}
            {wanted.length >= 2 && found.data ? (
              <ul className="mt-2 divide-y divide-divider">
                {found.data.map((guest) => (
                  <li key={guest.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ink">
                        {guest.name}
                        {guest.pastStays ? <Badge size="sm" tone="success">{plural(guest.pastStays, 'past stay')}</Badge> : null}
                        {guest.blockedReason ? <Badge size="sm" tone="danger">Do not accept</Badge> : null}
                      </p>
                      <p className="break-words text-label text-ink-secondary">{[guest.phone, guest.email].filter(Boolean).join(' · ') || 'No phone or email'}{guest.preferences ? ` · Likes: ${guest.preferences}` : ''}</p>
                      {guest.blockedReason ? <p className="text-label font-medium text-danger-text">{guest.blockedReason}</p> : null}
                    </div>
                    <Button variant="secondary" disabled={!!guest.blockedReason} aria-label={`Use ${guest.name}`} onClick={() => use(guest)}>Use</Button>
                  </li>
                ))}
                {found.data.length === 0 ? <li className="py-2.5 text-body text-ink-secondary">Nobody was found.</li> : null}
              </ul>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-body text-ink-secondary">{can('guest.create') ? <>Not here? <Button variant="secondary" icon={<Lucide.UserPlus size={14} />} onClick={addNew}>Add a new guest</Button></> : 'You may book for guests the hotel knows. Your role may not add new guests; a manager can allow it in Team & Roles.'}</div>
          </>
        )}
      </Card>

      {open ? (
        <>
          <Card>
            <CardTitle icon={Lucide.Contact} title="Contact and arrival" subtitle="ID details are asked for at check-in" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name" required><TextField maxLength={150} value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="Mobile" required><TextField type="tel" maxLength={30} value={draft.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
              <Field label="Nationality" required><TextField maxLength={100} value={draft.nationality} onChange={(e) => set({ nationality: e.target.value })} /></Field>
              <Field label="Email"><TextField type="email" maxLength={254} value={draft.email} onChange={(e) => set({ email: e.target.value })} /></Field>
              <Field label="Expected arrival time"><TextField type="time" value={draft.arrivalTime} onChange={(e) => set({ arrivalTime: e.target.value })} /></Field>
              <Field label="Reason for the visit">
                <SelectField value={draft.reason} onChange={(e) => set({ reason: e.target.value })}>
                  <option value="">Not asked</option>
                  {REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
                </SelectField>
              </Field>
              <Field label="Special requests" hint="The guest sees this"><TextArea rows={2} maxLength={2000} value={draft.requests} onChange={(e) => set({ requests: e.target.value })} /></Field>
              <Field label="Note for staff only"><TextArea rows={2} maxLength={2000} value={draft.note} onChange={(e) => set({ note: e.target.value })} /></Field>
            </div>
            {draft.isNew && known.data ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-warning-border bg-warning-bg px-3 py-2 text-body text-warning-text">
                <span className="min-w-0 flex-1">{known.data.name} already has this {digits(known.data.phone) === phone ? 'phone number' : 'email address'}.{known.data.blockedReason ? ' This guest is on the do-not-accept list.' : ''}</span>
                {known.data.blockedReason ? null : <Button variant="secondary" onClick={() => use(known.data!)}>Use {known.data.name}</Button>}
              </div>
            ) : null}
            {draft.guest?.blockedReason ? <div className="mt-3"><StepNotice tone="danger" text={`Do not accept: ${draft.guest.blockedReason}`} /></div> : null}
          </Card>
          <Card>
            <Checkbox checked={draft.forOther} onChange={(e) => set({ forOther: e.target.checked })} label="The guest is booking for someone else, or a company pays" />
            {draft.forOther ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Who made the booking"><TextField maxLength={150} value={draft.booker} onChange={(e) => set({ booker: e.target.value })} /></Field>
                <Field label="Company"><TextField maxLength={150} value={draft.company} onChange={(e) => set({ company: e.target.value })} /></Field>
                <Field label="Company GST number"><TextField maxLength={30} value={draft.gst} onChange={(e) => set({ gst: e.target.value })} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Room paid by"><SelectField value={draft.roomBillTo} onChange={(e) => set({ roomBillTo: e.target.value })}>{PAYERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</SelectField></Field>
                  <Field label="Extras paid by"><SelectField value={draft.extrasBillTo} onChange={(e) => set({ extrasBillTo: e.target.value })}>{PAYERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</SelectField></Field>
                </div>
              </div>
            ) : null}
          </Card>
        </>
      ) : null}
    </div>
  );
}
