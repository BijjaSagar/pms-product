import { useCallback, useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Badge } from '../../../shared/components/ui/display';
import { CardGrid, FilterChips, Meta, OpsEmpty, OpsError, OpsHeader, WorkCard, type ChipOption } from '../../../shared/components/ui/ops';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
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

type Stage = 'any' | 'OPEN' | 'IN_PROGRESS' | 'BLOCKING';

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
  const [stage, setStage] = useState<Stage>('any');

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

  const tickets = resource.data?.tickets ?? [];
  const staff = resource.data?.staff ?? [];
  const shown = tickets.filter((ticket) => {
    if (stage === 'any') return true;
    if (stage === 'BLOCKING') return ticket.blocksRoom;
    return ticket.status === stage;
  });

  if (!onServer) {
    return (
      <div className="pms-page pms-animate-fade-in">
        <OpsHeader title="Maintenance" subtitle="Repairs and faults" />
        <OpsEmpty icon={Lucide.Wrench} title="Maintenance is not available for this property" hint="Repairs are kept on the server, and this is a demonstration property." />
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

  const started = tickets.filter((ticket) => ticket.status === 'IN_PROGRESS').length;
  const blocking = tickets.filter((ticket) => ticket.blocksRoom).length;
  const urgent = tickets.filter((ticket) => ticket.priority === 'HIGH').length;
  const stages: ChipOption<Stage>[] = [
    { id: 'any', label: 'All', count: tickets.length },
    { id: 'OPEN', label: 'Open', count: tickets.length - started },
    { id: 'IN_PROGRESS', label: 'Started', count: started },
    { id: 'BLOCKING', label: 'Room out of service', count: blocking },
  ];

  return (
    <div className="pms-page pms-animate-fade-in">
      <OpsHeader
        title="Maintenance"
        subtitle="Repairs and faults, updated every 30 seconds"
        action={
          canReport ? (
            <Button variant="primary" icon={<Lucide.Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
              Report an issue
            </Button>
          ) : null
        }
      />

      {resource.error ? <OpsError message={`Could not load the repairs: ${resource.error}`} onRetry={refresh} /> : null}

      <SummaryStrip
        label="Repairs summary"
        columns="md:grid-cols-4"
        items={[
          { label: 'Open repairs', value: String(tickets.length), hint: 'not yet resolved', icon: Lucide.Wrench, tone: 'primary' },
          { label: 'Started', value: String(started), hint: 'someone is on it', icon: Lucide.Hammer, tone: 'info' },
          { label: 'Rooms out', value: String(blocking), hint: 'out of service', icon: Lucide.DoorClosed, tone: blocking > 0 ? 'danger' : 'neutral' },
          { label: 'Urgent', value: String(urgent), hint: 'do these first', icon: Lucide.AlertTriangle, tone: urgent > 0 ? 'warning' : 'neutral' },
        ]}
      />

      <FilterChips label="Progress" options={stages} value={stage} onChange={setStage} />

      {shown.length === 0 ? (
        <OpsEmpty
          icon={Lucide.CheckCircle2}
          title={tickets.length === 0 ? 'No open repairs' : 'No repairs in this view'}
          hint={tickets.length === 0 ? 'Everything is working. Report an issue when something breaks.' : 'Try another filter.'}
        />
      ) : (
        <CardGrid label="Repairs">
          {shown.map((ticket) => {
            const busy = busyId === ticket.id;
            const mayWork = canResolve && (canAssign || ticket.assigneeId === null || ticket.assigneeId === me?.user.id);
            return (
              <WorkCard
                key={ticket.id}
                tone={ticket.priority === 'HIGH' || ticket.blocksRoom ? 'danger' : ticket.status === 'IN_PROGRESS' ? 'info' : 'neutral'}
                title={ticket.title}
                subtitle={`${ticket.roomNumber ? `Room ${ticket.roomNumber}` : (ticket.location ?? 'No location')} · reported by ${ticket.reportedBy}`}
                badges={
                  <>
                    {ticket.blocksRoom ? <Badge tone="danger" size="sm">Out of service</Badge> : null}
                    {ticket.priority === 'HIGH' ? <Badge tone="warning" size="sm">Urgent</Badge> : null}
                    <Badge tone={ticket.status === 'IN_PROGRESS' ? 'info' : 'neutral'} size="sm" dot>{ticket.status === 'IN_PROGRESS' ? 'Started' : 'Open'}</Badge>
                  </>
                }
                footer={
                  <>
                    {mayWork && ticket.status === 'OPEN' ? (
                      <Button className="flex-1" disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.start(propertyId, ticket.id), 'Repair started')}>
                        Start
                      </Button>
                    ) : null}
                    {mayWork ? (
                      <Button variant="primary" className="flex-1" icon={<Lucide.Check size={16} aria-hidden="true" />} disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.resolve(propertyId, ticket.id), 'Repair done')}>
                        Resolved
                      </Button>
                    ) : null}
                    {canAssign ? (
                      <Button disabled={busy} onClick={() => void act(ticket, () => maintenanceApi.cancel(propertyId, ticket.id), 'Ticket cancelled')}>
                        Cancel
                      </Button>
                    ) : null}
                  </>
                }
              >
                {ticket.description ? <p className="rounded-lg bg-soft px-3 py-2 text-label text-ink">{ticket.description}</p> : null}
                {ticket.blocksRoom ? (
                  <Meta icon={Lucide.CalendarOff}>
                    Out of service from {ticket.blockedFrom}{ticket.blockedTo ? ` to ${ticket.blockedTo}` : ' until it is resolved'}
                  </Meta>
                ) : null}
                <Meta icon={Lucide.User}>{ticket.assigneeName ? `Given to ${ticket.assigneeName}` : 'Not given to anyone yet'}</Meta>
                {canAssign ? (
                  <SelectField
                    aria-label={`Give "${ticket.title}" to`}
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
              </WorkCard>
            );
          })}
        </CardGrid>
      )}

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
