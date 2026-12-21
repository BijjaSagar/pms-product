import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Badge } from '../../../shared/components/ui/display';
import { CardGrid, FilterChips, Meta, OpsEmpty, OpsError, OpsHeader, WorkCard, type ChipOption } from '../../../shared/components/ui/ops';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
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
      <div className="pms-page pms-animate-fade-in">
        <OpsHeader title="Lost and found" subtitle="Things guests left behind" />
        <OpsEmpty icon={Lucide.PackageSearch} title="Lost and found is not available for this property" hint="Items are kept on the server, and this is a demonstration property." />
      </div>
    );
  }
  if (resource.initialLoading) return <PageSkeleton />;

  const items = resource.data?.items ?? [];
  const filters: ChipOption<LostItem['status']>[] = FILTERS.map((filter) => ({ id: filter.value, label: filter.label }));
  const current = FILTERS.find((filter) => filter.value === status)?.label ?? '';

  return (
    <div className="pms-page pms-animate-fade-in">
      <OpsHeader
        title="Lost and found"
        subtitle="Things guests left behind"
        action={
          canManage ? (
            <Button variant="primary" icon={<Lucide.Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
              Log an item
            </Button>
          ) : null
        }
      />

      {resource.error ? <OpsError message={`Could not load the items: ${resource.error}`} onRetry={refresh} /> : null}

      <SummaryStrip
        label="Lost and found summary"
        columns="md:grid-cols-2"
        items={[
          { label: current, value: String(items.length), hint: 'items in this list', icon: Lucide.PackageSearch, tone: 'primary' },
          { label: 'Not matched', value: String(items.filter((item) => !item.guestName).length), hint: 'no guest named yet', icon: Lucide.UserX, tone: 'neutral' },
        ]}
      />

      <FilterChips label="Show" options={filters} value={status} onChange={setStatus} />

      {items.length === 0 ? (
        <OpsEmpty icon={Lucide.PackageSearch} title="Nothing here" hint={status === 'KEPT' ? 'Log an item when staff find something a guest left.' : undefined} />
      ) : (
        <CardGrid label="Items">
          {items.map((item) => (
            <WorkCard
              key={item.id}
              tone={item.status === 'KEPT' ? 'primary' : item.status === 'RETURNED' ? 'success' : 'neutral'}
              title={item.description}
              subtitle={`${item.roomNumber ? `Room ${item.roomNumber}` : (item.foundAt ?? 'Unknown place')} · found ${item.foundOn} by ${item.foundBy}`}
              badges={
                <Badge tone={item.status === 'KEPT' ? 'info' : item.status === 'RETURNED' ? 'success' : 'neutral'} size="sm" dot>
                  {FILTERS.find((filter) => filter.value === item.status)?.label}
                </Badge>
              }
              footer={
                canManage && item.status === 'KEPT' ? (
                  <>
                    <Button variant="primary" className="flex-1" icon={<Lucide.HandHelping size={16} aria-hidden="true" />} onClick={() => setClosing({ item, mode: 'return' })}>
                      Hand back
                    </Button>
                    <Button onClick={() => setClosing({ item, mode: 'dispose' })}>Throw away</Button>
                  </>
                ) : null
              }
            >
              {item.guestName ? <Meta icon={Lucide.User}>Probably belongs to {item.guestName}</Meta> : null}
              {item.storage ? <Meta icon={Lucide.Archive}>Kept: {item.storage}</Meta> : null}
              {item.status !== 'KEPT' ? (
                <Meta icon={Lucide.History}>
                  {item.status === 'RETURNED' ? `Handed to ${item.closedTo}` : 'Thrown away'} on {item.closedOn} by {item.closedBy}
                  {item.closingNote ? ` · ${item.closingNote}` : ''}
                </Meta>
              ) : null}
            </WorkCard>
          ))}
        </CardGrid>
      )}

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
