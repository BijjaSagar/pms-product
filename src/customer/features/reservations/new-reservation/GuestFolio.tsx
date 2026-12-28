import { Building2, Heart, Mail, Phone, Search, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Field } from '../../../../shared/components/ui/controls';
import { Avatar, Card, CardTitle } from '../../../../shared/components/ui/display';
import { EmptyNote, Meta } from '../../../../shared/components/ui/ops';
import { Button, IconButton, SelectField, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { guestFromApi } from '../../../../shared/services/adapters';
import { displayError } from '../../../../shared/services/errors';
import { guestApi } from '../../../../shared/services/guestApi';
import type { Guest } from '../../../../shared/types/index';
import { AddGuestModal } from './AddGuestModal';
import type { RoomOccupant } from './types';

/** Someone else staying, with the room they are in. */
export interface OtherGuest extends RoomOccupant {
  roomIndex: number;
}

const ROLES: readonly RoomOccupant['role'][] = ['Family member', 'Driver', 'Other'];

/** The guests of a booking: who it is for, who else stays, and what the desk should know. */
export function GuestFolio({ viewOnly, guest, others, guestCount, roomCount, notes, onGuest, onAddOther, onRole, onRemoveOther, onNotes }: {
  viewOnly: boolean;
  guest: Guest | null;
  others: OtherGuest[];
  /** Everyone the rooms are booked for. */
  guestCount: number;
  roomCount: number;
  notes: string;
  onGuest: (guest: Guest) => void;
  onAddOther: (guest: Guest) => void;
  onRole: (id: string, role: RoomOccupant['role']) => void;
  onRemoveOther: (id: string) => void;
  onNotes: (notes: string) => void;
}) {
  const [finding, setFinding] = useState<'primary' | 'other' | null>(null);
  const taken = [guest?.id, ...others.map((other) => other.id.replace(/^occupant-/, ''))];
  const findPrimary = !viewOnly && (!guest || finding === 'primary');

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle title="Guest folio" subtitle={`${(guest ? 1 : 0) + others.length} of ${guestCount} named`} />

      <div className={`grid grid-cols-1 gap-3 ${guest ? '@2xl:grid-cols-2' : ''}`}>
        <Panel
          title="Primary guest"
          action={guest && !viewOnly && (
            <Button onClick={() => setFinding(findPrimary ? null : 'primary')}>{findPrimary ? 'Keep guest' : 'Change'}</Button>
          )}
        >
          {findPrimary && (
            <GuestFinder
              taken={taken}
              onPick={(picked) => {
                onGuest(picked);
                setFinding(null);
              }}
            />
          )}
          {guest ? (
            <div className="flex items-start gap-3">
              <Avatar name={guest.name} size={40} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="break-words text-title font-semibold text-ink">{guest.name}</p>
                {guest.phone && <Meta icon={Phone}><span className="tnum">{guest.phone}</span></Meta>}
                {guest.email && <Meta icon={Mail}><span className="break-all">{guest.email}</span></Meta>}
                {guest.company && <Meta icon={Building2}>{guest.company}</Meta>}
                {guest.preferences.length > 0 && <Meta icon={Heart}>{guest.preferences.join(', ')}</Meta>}
                {!guest.phone && !viewOnly && <p className="text-label text-warning-text">No phone number, which a booking and a payment need</p>}
              </div>
            </div>
          ) : viewOnly ? <EmptyNote>No guest on this booking</EmptyNote> : null}
        </Panel>

        {guest && (
          <Panel
            title="Also staying"
            action={!viewOnly && (
              <Button onClick={() => setFinding(finding === 'other' ? null : 'other')}>
                {finding === 'other' ? 'Done' : <><UserPlus size={16} aria-hidden="true" /> Add guest</>}
              </Button>
            )}
          >
            {finding === 'other' && !viewOnly && <GuestFinder taken={taken} onPick={onAddOther} />}
            {others.length > 0 ? (
              <ul className="divide-y divide-hairline">
                {others.map((other) => (
                  <li key={other.id} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
                    <Avatar name={other.name} size={24} />
                    <div className="min-w-28 flex-1">
                      <p className="truncate text-body font-medium text-ink" title={other.name}>{other.name}</p>
                      {(viewOnly || roomCount > 1) && (
                        <p className="text-label text-ink-secondary">{[viewOnly && other.role, roomCount > 1 && `Room ${other.roomIndex}`].filter(Boolean).join(' · ')}</p>
                      )}
                    </div>
                    {!viewOnly && (
                      <>
                        <SelectField aria-label={`Who ${other.name} is`} value={other.role} onChange={(e) => onRole(other.id, e.target.value as RoomOccupant['role'])} className="w-36">
                          {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                        </SelectField>
                        <IconButton variant="plain" onClick={() => onRemoveOther(other.id)} aria-label={`Remove ${other.name}`} title="Remove guest">
                          <X size={16} aria-hidden="true" />
                        </IconButton>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : <EmptyNote>Nobody else is named yet</EmptyNote>}
          </Panel>
        )}
      </div>

      <Field label="Front desk and stay notes">
        <TextArea rows={2} value={notes} onChange={(e) => onNotes(e.target.value)} placeholder="Preferences, arrival notes or housekeeping requests" />
      </Field>
    </Card>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="pms-panel flex min-w-0 flex-col gap-3" aria-label={title}>
      <div className="flex min-h-(--btn-h) items-center justify-between gap-2">
        <h3 className="text-title font-semibold text-ink">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Looks a guest up in the directory, or adds a new one to it. */
function GuestFinder({ taken, onPick }: { taken: Array<string | undefined>; onPick: (guest: Guest) => void }) {
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const query = text.trim();
  // Debounced, and the previous results stay on screen until the new ones arrive, so the list does not flash.
  const [results, setResults] = useState<{ query: string; data: Guest[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!query) return;
    let active = true;
    const timer = setTimeout(() => {
      guestApi
        .list(query, 1, 6)
        .then((page) => {
          if (active) setResults({ query, data: page.data.map(guestFromApi), error: null });
        })
        .catch((cause: unknown) => {
          if (active) setResults({ query, data: [], error: displayError(cause) });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const settled = results?.query === query;
  const matches = (results?.data ?? []).filter((match) => !taken.includes(match.id));
  const pick = (guest: Guest) => {
    onPick(guest);
    setText('');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <Field label="Find guest">
            <TextField icon={<Search size={16} aria-hidden="true" />} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or phone number" />
          </Field>
        </div>
        <Button onClick={() => setAdding(true)}><UserPlus size={16} aria-hidden="true" /> New guest</Button>
      </div>

      {query && (
        <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-control border border-hairline">
          {settled && results.error ? (
            <li role="alert" className="px-3 py-2 text-label text-danger-text">Could not search guests: {results.error}</li>
          ) : matches.length > 0 ? (
            matches.map((match) => (
              <li key={match.id}>
                <Button variant="bare" onClick={() => pick(match)} className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left hover:bg-subtle">
                  <Avatar name={match.name} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium text-ink">{match.name}</span>
                    <span className="tnum block truncate text-label text-ink-secondary">{[match.phone, match.email].filter(Boolean).join(' · ') || 'No contact details'}</span>
                  </span>
                </Button>
              </li>
            ))
          ) : (
            <li className="break-words px-3 py-2 text-label text-ink-secondary">{settled ? `No other guest matches “${query}”` : 'Searching guests…'}</li>
          )}
        </ul>
      )}

      {adding && (
        <AddGuestModal
          initialQuery={query}
          onClose={() => setAdding(false)}
          onCreated={(guest) => {
            setAdding(false);
            pick(guest);
          }}
        />
      )}
    </div>
  );
}
