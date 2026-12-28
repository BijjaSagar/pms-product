import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { BirthDateField } from '../../../shared/components/ui/BirthDateField';
import { Field } from '../../../shared/components/ui/controls';
import { Badge } from '../../../shared/components/ui/display';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { ID_TYPES, stayApi, type CheckInState, type GuestChanges, type PhotoSide } from '../../../shared/services/stayApi';
import { StepNotice } from '../reservations/StayStepParts';
import { useDeskChange } from './deskHooks';
import { hotelToday } from './deskText';
import { PhotoCover } from './PhotoCover';

type Guest = CheckInState['guests'][number];
const isIndian = (nationality: string) => /^\s*(in|ind|india|indian)\s*$/i.test(nationality);

/** One adult as on the ID, with its photo. What is typed is saved together, also when some of it is still open. */
export function GuestIdForm({ reservationId, guest, needed, onSaved }: { reservationId: string; guest: Guest; needed: boolean; onSaved: (state: CheckInState) => void }) {
  const [draft, setDraft] = useState(() => ({
    fullName: guest.fullName, dob: guest.dob ?? '', gender: guest.gender ?? '', nationality: guest.nationality ?? '', phone: guest.phone ?? '', address: guest.address ?? '',
    idType: guest.idType ?? '', idExpires: guest.idExpires ?? '', visaExpires: guest.visaExpires ?? '', arrivedIndiaOn: guest.arrivedIndiaOn ?? '',
    comingFrom: guest.comingFrom ?? '', goingTo: guest.goingTo ?? '', visitReason: guest.visitReason ?? '', idNumber: '', visaNumber: '',
  }));
  const [photos, setPhotos] = useState<Partial<Record<PhotoSide, Blob>>>({});
  const [picked, setPicked] = useState<{ side: PhotoSide; file: File } | null>(null);
  const { busy, error, run } = useDeskChange();
  const set = (key: keyof typeof draft) => (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value });
  const foreign = draft.idType === 'OCI card' || (draft.nationality.trim() !== '' && !isIndian(draft.nationality));
  // The law asks for the papers of every guest from abroad, whoever they travel with.
  const asked = needed || foreign;
  const visa = foreign && draft.idType !== 'OCI card';
  const aadhaar = draft.idType === 'Aadhaar';
  const sameId = draft.idType === (guest.idType ?? '');

  const save = () => run(async () => {
    const { idNumber, visaNumber, ...rest } = draft;
    const body = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, value.trim() || null])) as unknown as GuestChanges;
    let state = await stayApi.saveGuest(reservationId, guest.guestNo, { ...body, fullName: draft.fullName, ...(idNumber.trim() ? { idNumber } : {}), ...(visaNumber.trim() ? { visaNumber } : {}) });
    for (const side of ['FRONT', 'BACK'] as const) {
      const photo = photos[side];
      if (photo) state = await stayApi.savePhoto(reservationId, guest.guestNo, side, photo);
    }
    onSaved(state);
  });
  const photoField = (side: PhotoSide, label: string, required: boolean) => {
    const there = !!photos[side] || (sameId && guest.photos.includes(side));
    return (
      <Field label={label} required={required} hint={there ? (photos[side] ? 'Ready, saved with the guest' : 'Saved') : draft.idType ? undefined : 'Choose the kind of ID first'}>
        <label className={`pms-input relative flex items-center gap-2 ${draft.idType ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
          {there ? <Lucide.CircleCheck size={16} className="flex-none text-success-text" aria-hidden="true" /> : <Lucide.Camera size={16} className="flex-none text-ink-secondary" aria-hidden="true" />}
          <span className="truncate">{there ? 'Added · change' : 'Take or choose a photo'}</span>
          <input
            type="file" accept="image/*" capture="environment" className="sr-only" aria-label={label} disabled={!draft.idType}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) setPicked({ side, file });
            }}
          />
        </label>
      </Field>
    );
  };

  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      {foreign ? <div><Badge tone="warning">Not Indian: Form III needed</Badge></div> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Full name as on the ID" required><TextField maxLength={150} value={draft.fullName} onChange={set('fullName')} /></Field>
        <Field label="Date of birth" required={asked}><BirthDateField value={draft.dob} onChange={(dob) => setDraft({ ...draft, dob })} /></Field>
        <Field label="Gender" required={asked}>
          <SelectField value={draft.gender} onChange={set('gender')}><option value="">Choose</option>{['Female', 'Male', 'Other'].map((item) => <option key={item}>{item}</option>)}</SelectField>
        </Field>
        <Field label="Nationality" required={asked} hint="For example Indian or United Kingdom"><TextField maxLength={60} value={draft.nationality} onChange={set('nationality')} /></Field>
        <Field label="Mobile number" required={foreign}><TextField type="tel" maxLength={30} value={draft.phone} onChange={set('phone')} /></Field>
        <Field label="Home address" required={asked}><TextField maxLength={300} value={draft.address} onChange={set('address')} /></Field>
        <Field label="Kind of ID" required={asked} hint={visa && draft.idType && draft.idType !== 'Passport' ? 'A guest from abroad shows a passport' : undefined}>
          <SelectField value={draft.idType} onChange={(event) => { set('idType')(event); setPhotos({}); }}><option value="">Choose</option>{ID_TYPES.map((item) => <option key={item}>{item}</option>)}</SelectField>
        </Field>
        <Field label={aadhaar ? 'Last 4 digits of the Aadhaar' : 'ID number'} required={asked} hint={sameId && guest.idLast4 ? `Saved, ends in ${guest.idLast4}. Type to replace it.` : undefined}>
          <TextField maxLength={aadhaar ? 4 : 30} inputMode={aadhaar ? 'numeric' : undefined} autoComplete="off" value={draft.idNumber} onChange={set('idNumber')} />
        </Field>
        {aadhaar || draft.idType === 'Voter ID' ? null : <Field label="ID valid until" required={visa}><TextField type="date" value={draft.idExpires} onChange={set('idExpires')} /></Field>}
        {photoField('FRONT', 'Photo of the ID, front', asked)}
        {photoField('BACK', 'Photo of the ID, back', false)}
        {visa ? (
          <>
            <Field label="Visa number" required hint={guest.visaLast4 ? `Saved, ends in ${guest.visaLast4}. Type to replace it.` : undefined}><TextField maxLength={30} autoComplete="off" value={draft.visaNumber} onChange={set('visaNumber')} /></Field>
            <Field label="Visa valid until" required><TextField type="date" value={draft.visaExpires} onChange={set('visaExpires')} /></Field>
          </>
        ) : null}
        {foreign ? (
          <>
            <Field label="Arrived in India on" required><TextField type="date" max={hotelToday()} value={draft.arrivedIndiaOn} onChange={set('arrivedIndiaOn')} /></Field>
            <Field label="Coming from" required><TextField maxLength={120} value={draft.comingFrom} onChange={set('comingFrom')} /></Field>
            <Field label="Going to next" required><TextField maxLength={120} value={draft.goingTo} onChange={set('goingTo')} /></Field>
            <Field label="Reason for the visit" required><TextField maxLength={60} value={draft.visitReason} onChange={set('visitReason')} /></Field>
          </>
        ) : null}
      </div>
      {error ? <StepNotice tone="danger" text={error} /> : null}
      <div><Button variant="primary" type="submit" disabled={busy || draft.fullName.trim().length < 2}>{busy ? 'Saving…' : 'Save guest'}</Button></div>
      {picked ? <PhotoCover file={picked.file} mustCover={aadhaar} onClose={() => setPicked(null)} onUse={(photo) => { setPhotos({ ...photos, [picked.side]: photo }); setPicked(null); }} /> : null}
    </form>
  );
}
