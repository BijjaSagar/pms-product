import { useCallback, useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import type { HousekeepingStaff } from '../../../shared/services/housekeepingTaskApi';
import { maintenanceApi, type MaintenanceTicket } from '../../../shared/services/maintenanceApi';
import { roomStatusApi, type RoomStatusRow } from '../../../shared/services/roomStatusApi';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';

const REFRESH_MS = 30_000;

interface Tickets {
  tickets: MaintenanceTicket[];
  staff: HousekeepingStaff[];
  rooms: RoomStatusRow[];
}

/** Repairs and faults: report one, take one on, finish one. A repair can take its room out of service. */
export function Maintenance() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const onServer = propertyId !== '' && isServerProperty(propertyId);
  const canReport = can('maintenance.create');
  const canAssign = can('maintenance.assign');
  const canResolve = can('maintenance.resolve');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async (): Promise<Tickets> => {
    if (!onServer) return { tickets: [], staff: [], rooms: [] };
    const [tickets, staff, rooms] = await Promise.all([
      maintenanceApi.list(propertyId),
      canAssign ? maintenanceApi.staff(propertyId) : Promise.resolve([]),
      canReport && can('housekeeping.read') ? roomStatusApi.list(propertyId) : Promise.resolve([]),
    ]);
    return { tickets, staff, rooms };
  }, [onServer, propertyId, canAssign, canReport, can]);
  const resource = useApiResource(load, [propertyId]);
  const { refresh } = resource;

  useEffect(() => {
    if (!onServer) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [onServer, refresh]);

  if (!onServer) {
    return (
      <div className="flex min-h-52 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
        <Lucide.Wrench size={22} className="text-ink-muted" aria-hidden="true" />
        <p className="text-body font-semibold text-ink">Maintenance is not available for this property</p>
        <p className="text-label text-ink-secondary">Repairs are kept on the server, and this is a demonstration property.</p>
      </div>
    );
  }
  if (resource.initialLoading) return <PageSkeleton />;

  async function act(ticket: MaintenanceTicket, run: () => Promise<unknown>, done: string) {
    setBusyId(ticket.id);
    try {
      await run();
      toast.success(done);
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setBusyId(null);
      refresh();
    }
  }

  const tickets = resource.data?.tickets ?? [];
  const staff = resource.data?.staff ?? [];

  return (
    <div className="flex flex-col gap-4 pms-animate-fade-in pb-8">
      {resource.error ? (
        <div className="flex items-center gap-2 rounded-xl bg-danger-bg p-4 text-body text-danger-text" role="alert">
          <Lucide.AlertCircle size={18} aria-hidden="true" />
          <span>Could not load the repairs: {resource.error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum text-label text-ink-secondary" aria-live="polite">{tickets.length} open</span>
        {canReport ? (
          <Button className="ml-auto min-h-11" onClick={() => setAdding(true)}>
            <Lucide.Plus size={16} aria-hidden="true" /> Report an issue
          </Button>
        ) : null}
      </div>

      {tickets.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
          <Lucide.CheckCircle2 size={22} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">No open repairs</p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-3">
        {tickets.map((ticket) => {
          const busy = busyId === ticket.id;
          const mayWork = canResolve && (canAssign || ticket.assigneeId === null || ticket.assigneeId === me?.user.id);
          return (
            <li key={ticket.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-title font-bold text-ink">{ticket.title}</p>
                  <p className="text-label text-ink-secondary">
                    {ticket.roomNumber ? `Room ${ticket.roomNumber}` : ticket.location} · reported by {ticket.reportedBy}
                  </p>
                </div>
                <div className="flex flex-none flex-wrap justify-end gap-1.5">
                  {ticket.blocksRoom ? <span className="rounded-full bg-danger-bg px-2.5 py-1 text-micro font-semibold text-danger-text">Out of service</span> : null}
                  {ticket.priority === 'HIGH' ? <span className="rounded-full bg-danger-bg px-2.5 py-1 text-micro font-semibold text-danger-text">Urgent</span> : null}
                  <span className="rounded-full bg-soft px-2.5 py-1 text-micro font-semibold text-ink">{ticket.status === 'IN_PROGRESS' ? 'Started' : 'Open'}</span>
                </div>
              </div>
              {ticket.description ? <p className="text-label text-ink">{ticket.description}</p> : null}
              {ticket.blocksRoom ? (
                <p className="text-micro text-ink-secondary">
                  Out of service from {ticket.blockedFrom}{ticket.blockedTo ? ` to ${ticket.blockedTo}` : ' until it is resolved'}
                </p>
              ) : null}
              <p className="text-micro text-ink-secondary">{ticket.assigneeName ? `Given to ${ticket.assigneeName}` : 'Not given to anyone yet'}</p>

              {canAssign ? (
                <SelectField
                  aria-label={`Give "${ticket.title}" to`}
                  className="min-h-11"
                  value={ticket.assigneeId ?? ''}
                  disabled={busy}
                  onChange={(event) => {
                    const value = event.target.value || null;
                    void act(ticket, () => maintenanceApi.assign(propertyId, ticket.id, value), 'Repair given');
                  }}
                >
                  <option value="">Nobody</option>
                  {staff.map((person) => (
                    <option key={person.id} value={person.id}>{person.name}</option>
                  ))}
                </SelectField>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {mayWork && ticket.status === 'OPEN' ? (
                  <Button variant="secondary" className="min-h-11 min-w-28 flex-1" disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.start(propertyId, ticket.id), 'Repair started')}>
                    Start
                  </Button>
                ) : null}
                {mayWork ? (
                  <Button className="min-h-11 min-w-28 flex-1" disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.resolve(propertyId, ticket.id), 'Repair done')}>
                    <Lucide.Check size={16} aria-hidden="true" /> Resolved
                  </Button>
                ) : null}
                {canAssign ? (
                  <Button variant="secondary" className="min-h-11" disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.cancel(propertyId, ticket.id), 'Ticket cancelled')}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {canReport ? (
        <ReportIssue
          open={adding}
          rooms={resource.data?.rooms ?? []}
          propertyId={propertyId}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function ReportIssue({ open, rooms, propertyId, onClose, onAdded }: { open: boolean; rooms: RoomStatusRow[]; propertyId: string; onClose: () => void; onAdded: () => void }) {
  const [roomId, setRoomId] = useState('');
  const [location, setLocation] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [blocks, setBlocks] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (title.trim().length < 3) {
      toast.error('Say what is wrong.');
      return;
    }
    setSaving(true);
    try {
      await maintenanceApi.report(propertyId, {
        title: title.trim(),
        priority,
        ...(roomId ? { roomId } : { location: location.trim() }),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(blocks && roomId ? { blocksRoom: true, ...(from ? { blockedFrom: from } : {}), ...(to ? { blockedTo: to } : {}) } : {}),
      });
      toast.success('Issue reported');
      setRoomId('');
      setLocation('');
      setTitle('');
      setDescription('');
      setPriority('NORMAL');
      setBlocks(false);
      setFrom('');
      setTo('');
      onAdded();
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
      title="Report an issue"
      subtitle="A repair for a room or another part of the hotel"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>Report</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          What is wrong
          <TextField className="min-h-11" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Air conditioner not cooling" />
        </label>
        {rooms.length > 0 ? (
          <label className="flex flex-col gap-1 text-label font-semibold text-ink">
            Room
            <SelectField className="min-h-11" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
              <option value="">Not a room</option>
              {rooms.map((room) => (
                <option key={room.roomId} value={room.roomId}>Room {room.roomNumber} · Floor {room.floor}</option>
              ))}
            </SelectField>
          </label>
        ) : null}
        {!roomId ? (
          <label className="flex flex-col gap-1 text-label font-semibold text-ink">
            Where
            <TextField className="min-h-11" value={location} maxLength={100} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Lobby lift" />
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          How urgent
          <SelectField className="min-h-11" value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="LOW">Can wait</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">Urgent</option>
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Details
          <TextArea rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        {roomId ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-soft p-3">
            <Checkbox checked={blocks} onChange={(event) => setBlocks(event.target.checked)} label="Take the room out of service" />
            {blocks ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-label font-semibold text-ink">
                  From
                  <TextField type="date" className="min-h-11" value={from} onChange={(event) => setFrom(event.target.value)} />
                </label>
                <label className="flex flex-col gap-1 text-label font-semibold text-ink">
                  Until (optional)
                  <TextField type="date" className="min-h-11" value={to} onChange={(event) => setTo(event.target.value)} />
                </label>
                <p className="col-span-2 text-micro text-ink-secondary">Leave From empty to start today, and Until empty to keep the room out until the repair is resolved.</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
