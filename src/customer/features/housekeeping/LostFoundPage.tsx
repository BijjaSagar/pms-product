import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { lostFoundApi, type LostItem } from '../../../shared/services/lostFoundApi';
import { roomStatusApi, type RoomStatusRow } from '../../../shared/services/roomStatusApi';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';

const FILTERS: Array<{ value: LostItem['status']; label: string }> = [
  { value: 'KEPT', label: 'Being kept' },
  { value: 'RETURNED', label: 'Handed back' },
  { value: 'DISPOSED', label: 'Thrown away' },
];

interface Closing {
  item: LostItem;
  mode: 'return' | 'dispose';
}

/** Things guests left behind: log them, keep track of where they are, hand them back or throw them away. */
export function LostFound() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const onServer = propertyId !== '' && isServerProperty(propertyId);
  const canManage = can('lostfound.manage');
  const [status, setStatus] = useState<LostItem['status']>('KEPT');
  const [adding, setAdding] = useState(false);
  const [closing, setClosing] = useState<Closing | null>(null);

  const load = useCallback(async () => {
    if (!onServer) return { items: [] as LostItem[], rooms: [] as RoomStatusRow[] };
    const [items, rooms] = await Promise.all([
      lostFoundApi.list(propertyId, status),
      canManage && can('housekeeping.read') ? roomStatusApi.list(propertyId) : Promise.resolve([]),
    ]);
    return { items, rooms };
  }, [onServer, propertyId, status, canManage, can]);
  const resource = useApiResource(load, [propertyId, status]);
  const { refresh } = resource;

  if (!onServer) {
    return (
      <div className="flex min-h-52 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
        <Lucide.PackageSearch size={22} className="text-ink-muted" aria-hidden="true" />
        <p className="text-body font-semibold text-ink">Lost and found is not available for this property</p>
        <p className="text-label text-ink-secondary">Items are kept on the server, and this is a demonstration property.</p>
      </div>
    );
  }
  if (resource.initialLoading) return <PageSkeleton />;

  const items = resource.data?.items ?? [];

  return (
    <div className="flex flex-col gap-4 pms-animate-fade-in pb-8">
      {resource.error ? (
        <div className="flex items-center gap-2 rounded-xl bg-danger-bg p-4 text-body text-danger-text" role="alert">
          <Lucide.AlertCircle size={18} aria-hidden="true" />
          <span>Could not load the items: {resource.error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <SelectField aria-label="Show" className="min-h-11 w-44" value={status} onChange={(event) => setStatus(event.target.value as LostItem['status'])}>
          {FILTERS.map((filter) => (
            <option key={filter.value} value={filter.value}>{filter.label}</option>
          ))}
        </SelectField>
        <span className="tnum text-label text-ink-secondary" aria-live="polite">{items.length} items</span>
        {canManage ? (
          <Button className="ml-auto min-h-11" onClick={() => setAdding(true)}>
            <Lucide.Plus size={16} aria-hidden="true" /> Log an item
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
          <Lucide.PackageSearch size={22} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">Nothing here</p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
            <p className="text-title font-bold text-ink">{item.description}</p>
            <p className="text-label text-ink-secondary">
              {item.roomNumber ? `Room ${item.roomNumber}` : item.foundAt} · found {item.foundOn} by {item.foundBy}
            </p>
            {item.guestName ? <p className="text-label text-ink">Probably belongs to {item.guestName}</p> : null}
            {item.storage ? <p className="text-micro text-ink-secondary">Kept: {item.storage}</p> : null}
            {item.status !== 'KEPT' ? (
              <p className="text-micro text-ink-secondary">
                {item.status === 'RETURNED' ? `Handed to ${item.closedTo}` : 'Thrown away'} on {item.closedOn} by {item.closedBy}
                {item.closingNote ? ` · ${item.closingNote}` : ''}
              </p>
            ) : null}
            {canManage && item.status === 'KEPT' ? (
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11 min-w-28 flex-1" onClick={() => setClosing({ item, mode: 'return' })}>
                  <Lucide.HandHelping size={16} aria-hidden="true" /> Hand back
                </Button>
                <Button variant="secondary" className="min-h-11" onClick={() => setClosing({ item, mode: 'dispose' })}>
                  Throw away
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {canManage ? (
        <LogItem
          open={adding}
          rooms={resource.data?.rooms ?? []}
          propertyId={propertyId}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}
      {canManage ? (
        <CloseItem
          closing={closing}
          propertyId={propertyId}
          onClose={() => setClosing(null)}
          onDone={() => {
            setClosing(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function LogItem({ open, rooms, propertyId, onClose, onDone }: { open: boolean; rooms: RoomStatusRow[]; propertyId: string; onClose: () => void; onDone: () => void }) {
  const [description, setDescription] = useState('');
  const [roomId, setRoomId] = useState('');
  const [foundAt, setFoundAt] = useState('');
  const [guestName, setGuestName] = useState('');
  const [storage, setStorage] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (description.trim().length < 3) {
      toast.error('Describe the item.');
      return;
    }
    setSaving(true);
    try {
      await lostFoundApi.log(propertyId, {
        description: description.trim(),
        ...(roomId ? { roomId } : { foundAt: foundAt.trim() }),
        ...(guestName.trim() ? { guestName: guestName.trim() } : {}),
        ...(storage.trim() ? { storage: storage.trim() } : {}),
      });
      toast.success('Item logged');
      setDescription('');
      setRoomId('');
      setFoundAt('');
      setGuestName('');
      setStorage('');
      onDone();
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Log an item"
      subtitle="Something a guest left behind"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>Log item</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          What is it
          <TextField className="min-h-11" value={description} maxLength={200} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Silver watch" />
        </label>
        {rooms.length > 0 ? (
          <label className="flex flex-col gap-1 text-label font-semibold text-ink">
            Room
            <SelectField className="min-h-11" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              <option value="">Not in a room</option>
              {rooms.map((room) => (
                <option key={room.roomId} value={room.roomId}>Room {room.roomNumber} · Floor {room.floor}</option>
              ))}
            </SelectField>
          </label>
        ) : null}
        {!roomId ? (
          <label className="flex flex-col gap-1 text-label font-semibold text-ink">
            Where it was found
            <TextField className="min-h-11" value={foundAt} maxLength={100} onChange={(event) => setFoundAt(event.target.value)} placeholder="e.g. Restaurant" />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Guest it may belong to (optional)
          <TextField className="min-h-11" value={guestName} maxLength={120} onChange={(event) => setGuestName(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Where it is kept (optional)
          <TextField className="min-h-11" value={storage} maxLength={100} onChange={(event) => setStorage(event.target.value)} placeholder="e.g. Front office safe" />
        </label>
      </div>
    </Drawer>
  );
}

function CloseItem({ closing, propertyId, onClose, onDone }: { closing: Closing | null; propertyId: string; onClose: () => void; onDone: () => void }) {
  const [handedTo, setHandedTo] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const handBack = closing?.mode === 'return';

  async function save() {
    if (!closing) return;
    if (handBack && handedTo.trim() === '') {
      toast.error('Say who it was handed to.');
      return;
    }
    setSaving(true);
    try {
      if (handBack) await lostFoundApi.giveBack(propertyId, closing.item.id, handedTo.trim(), note.trim() || undefined);
      else await lostFoundApi.dispose(propertyId, closing.item.id, note.trim() || undefined);
      toast.success(handBack ? 'Item handed back' : 'Item thrown away');
      setHandedTo('');
      setNote('');
      onDone();
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={closing !== null}
      onClose={onClose}
      title={handBack ? 'Hand back' : 'Throw away'}
      subtitle={closing?.item.description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>{handBack ? 'Hand back' : 'Throw away'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {handBack ? (
          <label className="flex flex-col gap-1 text-label font-semibold text-ink">
            Handed to
            <TextField className="min-h-11" value={handedTo} maxLength={120} onChange={(event) => setHandedTo(event.target.value)} placeholder="Name of the guest or courier" />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Note (optional)
          <TextArea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={handBack ? 'e.g. ID checked' : 'e.g. Unclaimed for 90 days'} />
        </label>
        {!handBack ? <p className="text-micro text-ink-secondary">The item stays in the list of thrown away items, with your name on it.</p> : null}
      </div>
    </Drawer>
  );
}
