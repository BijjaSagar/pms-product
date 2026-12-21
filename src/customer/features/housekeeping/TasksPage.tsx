import { useCallback, useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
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

/** Cleaning jobs on a phone: one card each with Start and Done. A supervisor also hands jobs out and adds new ones. */
export function HousekeepingTasks() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const onServer = propertyId !== '' && isServerProperty(propertyId);
  const supervisor = can('housekeeping.assign');
  const [scope, setScope] = useState<'mine' | 'all'>(supervisor ? 'all' : 'mine');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async (): Promise<Jobs> => {
    if (!onServer) return { tasks: [], staff: [], rooms: [] };
    const [tasks, staff, rooms] = await Promise.all([
      housekeepingTaskApi.list(propertyId, scope === 'mine' ? '?mine=true' : ''),
      supervisor ? housekeepingTaskApi.staff(propertyId) : Promise.resolve([]),
      supervisor ? roomStatusApi.list(propertyId) : Promise.resolve([]),
    ]);
    return { tasks, staff, rooms };
  }, [onServer, propertyId, scope, supervisor]);
  const resource = useApiResource(load, [propertyId, scope]);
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
        <Lucide.ClipboardCheck size={22} className="text-ink-muted" aria-hidden="true" />
        <p className="text-body font-semibold text-ink">Cleaning jobs are not available for this property</p>
        <p className="text-label text-ink-secondary">Housekeeping is kept on the server, and this is a demonstration property.</p>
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

  const tasks = resource.data?.tasks ?? [];
  const staff = resource.data?.staff ?? [];

  return (
    <div className="flex flex-col gap-4 pms-animate-fade-in pb-8">
      {resource.error ? (
        <div className="flex items-center gap-2 rounded-xl bg-danger-bg p-4 text-body text-danger-text" role="alert">
          <Lucide.AlertCircle size={18} aria-hidden="true" />
          <span>Could not load the jobs: {resource.error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {supervisor ? (
          <div className="flex gap-2" role="group" aria-label="Which jobs">
            {(['all', 'mine'] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={scope === value}
                onClick={() => setScope(value)}
                className={`min-h-11 cursor-pointer rounded-full border px-4 text-label font-semibold ${scope === value ? 'border-primary bg-soft text-ink' : 'border-border bg-surface text-ink-secondary'}`}
              >
                {value === 'all' ? 'All jobs' : 'My jobs'}
              </button>
            ))}
          </div>
        ) : null}
        <span className="tnum text-label text-ink-secondary" aria-live="polite">{tasks.length} to do</span>
        {supervisor ? (
          <Button className="ml-auto min-h-11" onClick={() => setAdding(true)}>
            <Lucide.Plus size={16} aria-hidden="true" /> Add job
          </Button>
        ) : null}
      </div>

      {tasks.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
          <Lucide.CheckCircle2 size={22} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">Nothing to clean right now</p>
          <p className="text-label text-ink-secondary">Rooms appear here when a guest checks out.</p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-3">
        {tasks.map((task) => {
          const busy = busyId === task.id;
          const mineToDo = task.assigneeId === null || task.assigneeId === me?.user.id || supervisor;
          return (
            <li key={task.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="tnum text-title font-bold text-ink">Room {task.roomNumber}</p>
                  <p className="text-label text-ink-secondary">
                    {KIND_LABEL[task.kind]}{task.floor !== null ? ` · Floor ${task.floor}` : ''}
                  </p>
                </div>
                <div className="flex flex-none flex-wrap justify-end gap-1.5">
                  {task.priority === 'HIGH' ? <span className="rounded-full bg-danger-bg px-2.5 py-1 text-micro font-semibold text-danger-text">Urgent</span> : null}
                  <span className="rounded-full bg-soft px-2.5 py-1 text-micro font-semibold text-ink">{task.status === 'IN_PROGRESS' ? 'Started' : 'To do'}</span>
                </div>
              </div>
              {task.note ? <p className="text-label text-ink">{task.note}</p> : null}
              <p className="text-micro text-ink-secondary">{task.assigneeName ? `Given to ${task.assigneeName}` : 'Not given to anyone yet'}</p>

              {supervisor ? (
                <SelectField
                  aria-label={`Give room ${task.roomNumber} to`}
                  className="min-h-11"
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

              <div className="flex flex-wrap gap-2">
                {task.status === 'OPEN' && mineToDo ? (
                  <Button
                    variant="secondary"
                    className="min-h-11 min-w-28 flex-1"
                    disabled={busy}
                    onClick={() => void act(task, () => housekeepingTaskApi.start(propertyId, task.id), `Room ${task.roomNumber} started`)}
                  >
                    Start
                  </Button>
                ) : null}
                {mineToDo ? (
                  <Button
                    className="min-h-11 min-w-28 flex-1"
                    disabled={busy}
                    onClick={() => void act(task, () => housekeepingTaskApi.complete(propertyId, task.id), `Room ${task.roomNumber} is clean`)}
                  >
                    <Lucide.Check size={16} aria-hidden="true" /> Done
                  </Button>
                ) : null}
                {supervisor ? (
                  <Button
                    variant="secondary"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() => void act(task, () => housekeepingTaskApi.cancel(propertyId, task.id), `Job for room ${task.roomNumber} cancelled`)}
                  >
                    Cancel job
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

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
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Room
          <SelectField className="min-h-11" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
            <option value="">Choose a room</option>
            {rooms.map((room) => (
              <option key={room.roomId} value={room.roomId}>Room {room.roomNumber} · Floor {room.floor}</option>
            ))}
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Give to
          <SelectField className="min-h-11" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Nobody yet</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>{person.name}</option>
            ))}
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          How urgent
          <SelectField className="min-h-11" value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option value="LOW">Can wait</option>
            <option value="NORMAL">Normal</option>
            <option value="HIGH">Urgent</option>
          </SelectField>
        </label>
        <label className="flex flex-col gap-1 text-label font-semibold text-ink">
          Note
          <TextArea rows={3} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Anything the cleaner should know" />
        </label>
      </div>
    </Drawer>
  );
}
