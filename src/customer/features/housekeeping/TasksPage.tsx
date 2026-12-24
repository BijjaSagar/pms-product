import { useCallback, useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { RoomTag } from '../../../shared/components/ui/RoomTag';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer, Modal } from '../../../shared/components/ui/overlays';
import { Badge } from '../../../shared/components/ui/display';
import { CardGrid, FilterChips, Meta, OpsEmpty, OpsError, OpsHeader, WorkCard, type ChipOption } from '../../../shared/components/ui/ops';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { Button, SelectField, TextArea } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { housekeepingTaskApi, type HousekeepingStaff, type HousekeepingTask } from '../../../shared/services/housekeepingTaskApi';
import { roomStatusApi, type RoomStatusRow } from '../../../shared/services/roomStatusApi';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';

const REFRESH_MS = 30_000;
const KIND_LABEL: Record<HousekeepingTask['kind'], string> = { DEPARTURE: 'Departure clean', STAYOVER: 'Stay-over clean', MANUAL: 'Extra job' };

interface Jobs {
  tasks: HousekeepingTask[];
  staff: HousekeepingStaff[];
  rooms: RoomStatusRow[];
}

type Scope = 'all' | 'mine';
type Stage = 'any' | 'OPEN' | 'IN_PROGRESS';

/** Cleaning jobs: a card each with Start and Done. A supervisor also hands jobs out and adds new ones. */
export function HousekeepingTasks() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const onServer = propertyId !== '' && isServerProperty(propertyId);
  const supervisor = can('housekeeping.assign');
  const inspector = can('housekeeping.inspect');
  const [scope, setScope] = useState<Scope>(supervisor ? 'all' : 'mine');
  const [stage, setStage] = useState<Stage>('any');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async (): Promise<Jobs> => {
    if (!onServer) return { tasks: [], staff: [], rooms: [] };
    const [tasks, staff, rooms] = await Promise.all([
      housekeepingTaskApi.list(propertyId, scope === 'mine' ? '?mine=true' : ''),
      supervisor ? housekeepingTaskApi.staff(propertyId) : Promise.resolve([]),
      supervisor || inspector ? roomStatusApi.list(propertyId) : Promise.resolve([]),
    ]);
    return { tasks, staff, rooms };
  }, [onServer, propertyId, scope, supervisor, inspector]);
  const resource = useApiResource(load, [propertyId, scope]);
  const { refresh } = resource;

  useEffect(() => {
    if (!onServer) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [onServer, refresh]);

  const tasks = resource.data?.tasks ?? [];
  const staff = resource.data?.staff ?? [];
  const toInspect = inspector ? (resource.data?.rooms ?? []).filter((room) => room.statusKind === 'TO_BE_INSPECTED') : [];
  const shown = tasks.filter((task) => stage === 'any' || task.status === stage);

  if (!onServer) {
    return (
      <div className="pms-page pms-animate-fade-in">
        <OpsHeader title="Cleaning jobs" subtitle="Rooms waiting to be cleaned" />
        <OpsEmpty icon={Lucide.ClipboardCheck} title="Cleaning jobs are not available for this property" hint="Housekeeping is kept on the server, and this is a demonstration property." />
      </div>
    );
  }
  if (resource.initialLoading) return <PageSkeleton />;

  async function act(task: HousekeepingTask, run: () => Promise<unknown>, done: string) {
    setBusyId(task.id);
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

  const started = tasks.filter((task) => task.status === 'IN_PROGRESS').length;
  const urgent = tasks.filter((task) => task.priority === 'HIGH').length;
  const unassigned = tasks.filter((task) => task.assigneeId === null).length;
  const stages: ChipOption<Stage>[] = [
    { id: 'any', label: 'All', count: tasks.length },
    { id: 'OPEN', label: 'To do', count: tasks.length - started },
    { id: 'IN_PROGRESS', label: 'Started', count: started },
  ];
  const scopes: ChipOption<Scope>[] = [
    { id: 'all', label: 'All jobs' },
    { id: 'mine', label: 'My jobs' },
  ];

  return (
    <div className="pms-page pms-animate-fade-in">
      <OpsHeader
        title="Cleaning jobs"
        subtitle="Rooms waiting to be cleaned, updated every 30 seconds"
        action={
          supervisor ? (
            <Button variant="primary" icon={<Lucide.Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
              Add job
            </Button>
          ) : null
        }
      />

      {resource.error ? <OpsError message={`Could not load the jobs: ${resource.error}`} onRetry={refresh} /> : null}

      <SummaryStrip
        label="Cleaning summary"
        columns="md:grid-cols-4"
        items={[
          { label: 'To clean', value: String(tasks.length), hint: 'open jobs', icon: Lucide.SprayCan, tone: 'primary' },
          { label: 'Started', value: String(started), hint: 'being cleaned now', icon: Lucide.Timer, tone: 'info' },
          { label: 'Urgent', value: String(urgent), hint: 'do these first', icon: Lucide.AlertTriangle, tone: urgent > 0 ? 'danger' : 'neutral' },
          { label: 'Not given out', value: String(unassigned), hint: 'nobody has these yet', icon: Lucide.UserX, tone: unassigned > 0 ? 'warning' : 'neutral' },
        ]}
      />

      {toInspect.length > 0 ? <Inspections rooms={toInspect} propertyId={propertyId} onDone={refresh} /> : null}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {supervisor ? <FilterChips label="Which jobs" options={scopes} value={scope} onChange={setScope} /> : null}
        <FilterChips label="Progress" options={stages} value={stage} onChange={setStage} />
      </div>

      {shown.length === 0 ? (
        <OpsEmpty
          icon={Lucide.CheckCircle2}
          title={tasks.length === 0 ? 'Nothing to clean right now' : 'No jobs in this view'}
          hint={tasks.length === 0 ? 'Rooms appear here when a guest checks out.' : 'Try another progress filter.'}
        />
      ) : (
        <CardGrid label="Cleaning jobs">
          {shown.map((task) => {
            const busy = busyId === task.id;
            const mineToDo = task.assigneeId === null || task.assigneeId === me?.user.id || supervisor;
            return (
              <WorkCard
                key={task.id}
                tone={task.priority === 'HIGH' ? 'danger' : task.status === 'IN_PROGRESS' ? 'info' : 'neutral'}
                title={<RoomTag>{task.roomNumber}</RoomTag>}
                subtitle={`${KIND_LABEL[task.kind]}${task.floor !== null ? ` · Floor ${task.floor}` : ''}`}
                badges={
                  <>
                    {task.priority === 'HIGH' ? <Badge tone="danger" size="sm">Urgent</Badge> : null}
                    <Badge tone={task.status === 'IN_PROGRESS' ? 'info' : 'neutral'} size="sm" dot>{task.status === 'IN_PROGRESS' ? 'Started' : 'To do'}</Badge>
                  </>
                }
                footer={
                  <>
                    {task.status === 'OPEN' && mineToDo ? (
                      <Button className="flex-1" disabled={busy} onClick={() => void act(task, () => housekeepingTaskApi.start(propertyId, task.id), `Room ${task.roomNumber} started`)}>
                        Start
                      </Button>
                    ) : null}
                    {mineToDo ? (
                      <Button variant="primary" className="flex-1" icon={<Lucide.Check size={16} aria-hidden="true" />} disabled={busy} onClick={() => void act(task, () => housekeepingTaskApi.complete(propertyId, task.id), `Room ${task.roomNumber} is clean`)}>
                        Done
                      </Button>
                    ) : null}
                    {supervisor ? (
                      <Button disabled={busy} onClick={() => void act(task, () => housekeepingTaskApi.cancel(propertyId, task.id), `Job for room ${task.roomNumber} cancelled`)}>
                        Cancel job
                      </Button>
                    ) : null}
                  </>
                }
              >
                {task.note ? <p className="rounded-lg bg-subtle px-3 py-2 text-label text-ink">{task.note}</p> : null}
                <Meta icon={Lucide.User}>{task.assigneeName ? `Given to ${task.assigneeName}` : 'Not given to anyone yet'}</Meta>
                {supervisor ? (
                  <SelectField
                    aria-label={`Give room ${task.roomNumber} to`}
                    value={task.assigneeId ?? ''}
                    disabled={busy}
                    onChange={(event) => {
                      const value = event.target.value || null;
                      void act(task, () => housekeepingTaskApi.assign(propertyId, task.id, value), 'Job given');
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

      {supervisor ? (
        <AddJob
          open={adding}
          rooms={resource.data?.rooms ?? []}
          staff={staff}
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

/** Cleaned rooms that someone has to look at before they are given to a guest. */
function Inspections({ rooms, propertyId, onDone }: { rooms: RoomStatusRow[]; propertyId: string; onDone: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failing, setFailing] = useState<RoomStatusRow | null>(null);
  const [note, setNote] = useState('');
  const inspect = async (room: RoomStatusRow, result: 'PASS' | 'FAIL') => {
    setBusyId(room.roomId);
    try {
      await roomStatusApi.inspect(propertyId, room.roomId, result, result === 'FAIL' ? note.trim() : undefined);
      toast.success(result === 'PASS' ? `Room ${room.roomNumber} is ready` : `Room ${room.roomNumber} is cleaned again`);
      setFailing(null);
      setNote('');
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setBusyId(null);
      onDone();
    }
  };
  return (
    <section aria-label="Rooms to inspect" className="flex flex-col gap-3">
      <h2 className="text-title font-semibold text-ink">To inspect</h2>
      <CardGrid label="Rooms to inspect">
        {rooms.map((room) => (
          <WorkCard
            key={room.roomId}
            tone="warning"
            title={<RoomTag>{room.roomNumber}</RoomTag>}
            subtitle={`${room.category} · Floor ${room.floor}`}
            footer={
              <>
                <Button className="flex-1" disabled={busyId !== null} onClick={() => setFailing(room)}>Clean again</Button>
                <Button variant="primary" className="flex-1" icon={<Lucide.Check size={16} aria-hidden="true" />} disabled={busyId !== null} onClick={() => void inspect(room, 'PASS')}>Passed</Button>
              </>
            }
          >
            <Meta icon={Lucide.SprayCan}>{room.updatedBy ? `Cleaned by ${room.updatedBy}` : 'Cleaned'}</Meta>
          </WorkCard>
        ))}
      </CardGrid>
      <Modal
        open={failing !== null}
        onClose={() => setFailing(null)}
        title={`Clean room ${failing?.roomNumber ?? ''} again?`}
        subtitle="An urgent cleaning job is made"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFailing(null)}>Cancel</Button>
            <Button variant="primary" disabled={busyId !== null || note.trim() === ''} onClick={() => failing && void inspect(failing, 'FAIL')}>Clean again</Button>
          </>
        }
      >
        <label className="flex flex-col gap-1 text-label font-medium text-ink">
          What is not clean?
          <TextArea rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="The cleaner sees this" />
        </label>
      </Modal>
    </section>
  );
}

function AddJob({
  open,
  rooms,
  staff,
  propertyId,
  onClose,
  onAdded,
}: {
  open: boolean;
  rooms: RoomStatusRow[];
  staff: HousekeepingStaff[];
  propertyId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [roomId, setRoomId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!roomId) {
      toast.error('Choose a room.');
      return;
    }
    setSaving(true);
    try {
      await housekeepingTaskApi.create(propertyId, { roomId, priority, ...(assigneeId ? { assigneeId } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
      toast.success('Job added');
      setRoomId('');
      setAssigneeId('');
      setPriority('NORMAL');
      setNote('');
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
      title="Add a job"
      subtitle="Clean a room that has no check-out behind it"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>Add job</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-label font-medium text-ink">
          Room
          <SelectField className="min-h-11" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
            <option value="">Choose a room</option>
            {rooms.map((room) => (
              <option key={room.roomId} value={room.roomId}>Room {room.roomNumber} · Floor {room.floor}</option>
            ))}
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-medium text-ink">
          Give to
          <SelectField className="min-h-11" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Nobody yet</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-medium text-ink">
          How urgent
          <SelectField className="min-h-11" value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="LOW">Can wait</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">Urgent</option>
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-medium text-ink">
          Note
          <TextArea rows={3} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Anything the cleaner should know" />
        </label>
      </div>
    </Drawer>
  );
}
