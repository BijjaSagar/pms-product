import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Field } from '../../../shared/components/ui/controls';
import { Badge } from '../../../shared/components/ui/display';
import { CardGrid, FilterChips, Meta, OpsEmpty, OpsError, OpsHeader, WorkCard } from '../../../shared/components/ui/ops';
import type { ChipOption } from '../../../shared/components/ui/ops';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { ownerApi } from '../../../shared/services/ownerApi';
import { rmTaskApi } from '../../../shared/services/rmTaskApi';
import type { RmTask } from '../../../shared/services/rmTaskApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { todayIso } from '../../../shared/utils/date';
import { toast } from '../../../shared/utils/toast';

type Tab = 'open' | 'done';

const dayLabel = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const isLate = (t: RmTask, today: string) => t.status === 'OPEN' && t.dueDate !== null && t.dueDate < today;

/** Add or change a task. An existing task keeps its owner. */
function TaskDialog({ task, onClose, onSaved }: { task: RmTask | null; onClose: () => void; onSaved: () => void }) {
  const owners = useApiResource(() => ownerApi.list(), []);
  const [ownerId, setOwnerId] = useState(task?.ownerId ?? '');
  const [title, setTitle] = useState(task?.title ?? '');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = {
    owner: !task && !ownerId ? 'Choose the owner this is for.' : undefined,
    title: title.trim().length < 3 ? 'Say what is to be done.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.owner || errors.title) return;
    setSaving(true);
    setError(null);
    try {
      if (task) {
        await rmTaskApi.update(task.id, { title: title.trim(), notes: notes.trim(), dueDate: dueDate || null, version: task.version });
      } else {
        await rmTaskApi.create({ ownerId, title: title.trim(), ...(notes.trim() ? { notes: notes.trim() } : {}), ...(dueDate ? { dueDate } : {}) });
      }
      toast(task ? 'Task updated' : 'Task added', { tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={task ? 'Edit task' : 'Add a task'}
      subtitle="The owner can read it, so keep the wording something you would say to them."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}>
            {saving ? 'Saving…' : 'Save task'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 py-2 sm:grid-cols-2">
        <Field label="Owner" required error={attempted ? errors.owner : undefined} className="sm:col-span-2">
          <SelectField value={ownerId} onChange={(e) => setOwnerId(e.target.value)} disabled={!!task}>
            <option value="">{owners.initialLoading ? 'Loading owners…' : 'Choose an owner'}</option>
            {(owners.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            {task && !(owners.data ?? []).some((o) => o.id === task.ownerId) ? <option value={task.ownerId}>{task.ownerName}</option> : null}
          </SelectField>
        </Field>
        <Field label="What is to be done" required error={attempted ? errors.title : undefined} className="sm:col-span-2">
          <TextField autoFocus value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Due date">
          <TextField type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <TextArea rows={3} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text sm:col-span-2">{error}</p> : null}
      </div>
    </Modal>
  );
}

/**
 * An RM's follow-ups for the owners they look after (`rm`), and the same list read only for the owner (`owner`),
 * who sees what their manager has noted for them.
 */
export function RmTasksPage({ mode, onChanged }: { mode: 'rm' | 'owner'; /** Called after a change, so a badge elsewhere is read again. */ onChanged?: () => void }) {
  const tasks = useApiResource(() => rmTaskApi.list(), []);
  const [tab, setTab] = useState<Tab>('open');
  const [editing, setEditing] = useState<RmTask | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const today = todayIso();

  const all = useMemo(() => tasks.data ?? [], [tasks.data]);
  const open = all.filter((t) => t.status === 'OPEN');
  const done = all.filter((t) => t.status === 'DONE');
  const visible = tab === 'open' ? open : done;
  const late = open.filter((t) => isLate(t, today)).length;
  const chips: ChipOption<Tab>[] = [
    { id: 'open', label: 'Open', count: open.length },
    { id: 'done', label: 'Done', count: done.length },
  ];
  const reload = () => {
    tasks.refresh();
    onChanged?.();
  };

  const toggle = async (t: RmTask) => {
    setBusy(t.id);
    try {
      await rmTaskApi.update(t.id, { status: t.status === 'OPEN' ? 'DONE' : 'OPEN', version: t.version });
      reload();
    } catch (cause) {
      toast('Could not change the task', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pms-page">
      <OpsHeader
        title={mode === 'rm' ? 'Tasks' : 'Updates from your manager'}
        subtitle={mode === 'rm' ? 'Follow-ups for the owners you look after' : 'What your Relationship Manager is working on for you'}
        action={mode === 'rm' ? <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setEditing('new')}>Add a task</Button> : undefined}
      />
      {tasks.error && !tasks.data ? <OpsError message={tasks.error} onRetry={tasks.refresh} /> : null}
      <FilterChips label="Tasks" options={chips} value={tab} onChange={setTab} />
      {late > 0 && tab === 'open' ? (
        <p className="flex items-center gap-2 rounded-xl border border-warning-border bg-warning-bg px-4 py-2.5 text-label text-warning-text" role="status">
          <Lucide.AlarmClock size={16} aria-hidden="true" />
          {late === 1 ? '1 task is past its due date.' : `${late} tasks are past their due date.`}
        </p>
      ) : null}

      {tasks.initialLoading ? <CardSkeleton /> : visible.length === 0 ? (
        <OpsEmpty
          icon={Lucide.ListChecks}
          title={tab === 'open' ? 'Nothing open' : 'Nothing finished yet'}
          hint={mode === 'rm' ? 'Add a task to keep track of what you owe an owner.' : 'Your manager’s notes and follow-ups appear here.'}
        />
      ) : (
        <CardGrid label="Tasks">
          {visible.map((t) => (
            <WorkCard
              key={t.id}
              tone={isLate(t, today) ? 'danger' : t.status === 'DONE' ? 'success' : 'primary'}
              title={t.title}
              subtitle={mode === 'rm' ? t.ownerName : `From ${t.rmName}`}
              badges={
                t.status === 'DONE' ? <Badge tone="success" size="sm">Done</Badge>
                  : isLate(t, today) ? <Badge tone="danger" size="sm">Overdue</Badge> : <Badge tone="info" size="sm">Open</Badge>
              }
              footer={mode === 'rm' ? (
                <>
                  <Button variant="secondary" onClick={() => void toggle(t)} disabled={busy === t.id} icon={t.status === 'OPEN' ? <Lucide.Check size={14} /> : <Lucide.RotateCcw size={14} />}>
                    {t.status === 'OPEN' ? 'Mark done' : 'Reopen'}
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(t)} icon={<Lucide.Pencil size={14} />}>Edit</Button>
                </>
              ) : undefined}
            >
              {t.notes ? <p className="whitespace-pre-wrap break-words text-body text-ink">{t.notes}</p> : null}
              {t.dueDate ? <Meta icon={Lucide.CalendarDays}>Due {dayLabel(t.dueDate)}</Meta> : null}
              {t.completedAt ? <Meta icon={Lucide.CheckCircle2}>Finished {new Date(t.completedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Meta> : null}
            </WorkCard>
          ))}
        </CardGrid>
      )}

      {editing ? <TaskDialog task={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} /> : null}
    </div>
  );
}
