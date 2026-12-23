import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field } from '../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../shared/components/ui/display';
import { OpsError } from '../../shared/components/ui/ops';
import { ConfirmDialog, Modal, PromptDialog } from '../../shared/components/ui/overlays';
import { Button, Checkbox, IconButton, SelectField, TextArea, TextField } from '../../shared/components/ui/primitives';
import { useAuth } from '../../shared/features/auth/AuthContext';
import { posSopApi, type Checklist, type ChecklistKind } from '../../shared/services/posSopApi';
import { toast } from '../../shared/utils/toast';
import { usePos } from '../posContext';
import { clock } from '../posData';
import { Empty } from '../PosPage';
import { attempt, useServer } from '../useServer';

const FORM = 'pos-checklist-form';
const KINDS: { id: ChecklistKind; label: string; icon: Lucide.LucideIcon }[] = [
  { id: 'OPENING', label: 'Opening', icon: Lucide.Sunrise },
  { id: 'DURING', label: 'During service', icon: Lucide.Clock },
  { id: 'CLOSING', label: 'Closing', icon: Lucide.Moon },
  { id: 'HYGIENE', label: 'Cleaning and hygiene', icon: Lucide.SprayCan },
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const daysText = (weekdays: number[]) => (weekdays.length ? weekdays.map((day) => DAYS[day - 1]).join(', ') : 'Every day');

function ChecklistDialog({ propertyId, checklist, onClose, onSaved }: { propertyId: string; checklist: Checklist | null; onClose: () => void; onSaved: () => void }) {
  const { outlets } = usePos();
  const [title, setTitle] = useState(checklist?.title ?? '');
  const [kind, setKind] = useState<ChecklistKind>(checklist?.kind ?? 'OPENING');
  const [outletId, setOutletId] = useState(checklist?.outletId ?? '');
  const [steps, setSteps] = useState(checklist?.nextSteps.join('\n') ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(checklist?.weekdays.length ? checklist.weekdays : [1, 2, 3, 4, 5, 6, 7]);
  const [saving, setSaving] = useState(false);
  const typed = steps.split('\n').map((step) => step.trim()).filter(Boolean);
  const valid = title.trim() !== '' && typed.length > 0 && weekdays.length > 0;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const body = { title: title.trim(), kind, outletId: outletId || undefined, steps: typed, weekdays };
    const done = await attempt(() => (checklist ? posSopApi.updateChecklist(propertyId, checklist.id, body) : posSopApi.addChecklist(propertyId, body)));
    setSaving(false);
    if (!done) return;
    onSaved();
    toast(checklist ? 'Checklist updated' : 'Checklist added', { detail: title.trim(), tone: 'success' });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={checklist ? `Edit ${checklist.title}` : 'Add a checklist'}
      subtitle={checklist?.ticks.length ? 'It is begun today, so new steps show from the next time' : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form={FORM} disabled={saving || !valid}>
            {checklist ? 'Save' : 'Add'}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        className="grid grid-cols-1 gap-3.5 py-2 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label="Title" required className="sm:col-span-2">
          <TextField autoFocus value={title} maxLength={80} placeholder="Kitchen opening" onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="When">
          <SelectField value={kind} onChange={(e) => setKind(e.target.value as ChecklistKind)}>
            {KINDS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label="Where">
          <SelectField value={outletId} onChange={(e) => setOutletId(e.target.value)}>
            <option value="">Whole property</option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </SelectField>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="pms-label mb-1.5">Days</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {DAYS.map((day, index) => (
              <Checkbox key={day} label={day} checked={weekdays.includes(index + 1)} onChange={(e) => setWeekdays(e.target.checked ? [...weekdays, index + 1].sort() : weekdays.filter((entry) => entry !== index + 1))} />
            ))}
          </div>
        </fieldset>
        <Field label="Steps" required hint="One step on each line" className="sm:col-span-2">
          <TextArea rows={8} value={steps} placeholder={'Switch on the gas and check for leaks\nNote the fridge temperature'} onChange={(e) => setSteps(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function ChecklistCard({ checklist, today, mayWrite, onTick, onNote, onEdit, onRemove }: {
  checklist: Checklist;
  today: boolean;
  mayWrite: boolean;
  onTick: (position: number, done: boolean) => void;
  onNote: (position: number) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const kind = KINDS.find((entry) => entry.id === checklist.kind)!;
  const done = checklist.ticks.length;
  const complete = done === checklist.steps.length;
  return (
    <Card>
      <CardTitle
        icon={kind.icon}
        title={checklist.title}
        subtitle={`${kind.label} · ${checklist.outlet ?? 'Whole property'} · ${daysText(checklist.weekdays)}`}
        badge={
          checklist.due ? (
            <Badge tone={complete ? 'success' : today ? 'warning' : 'danger'} size="sm">
              {complete ? 'Done' : `${done} of ${checklist.steps.length}`}
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm">Not today</Badge>
          )
        }
        action={
          mayWrite && today && checklist.active ? (
            <>
              <IconButton title={`Edit ${checklist.title}`} aria-label={`Edit ${checklist.title}`} onClick={onEdit}>
                <Lucide.Pencil size={14} />
              </IconButton>
              <IconButton title={`Remove ${checklist.title}`} aria-label={`Remove ${checklist.title}`} onClick={onRemove}>
                <Lucide.Trash2 size={14} />
              </IconButton>
            </>
          ) : undefined
        }
      />
      <ul className="flex flex-col">
        {checklist.steps.map((step, position) => {
          const tick = checklist.ticks.find((entry) => entry.position === position);
          const locked = !today || !checklist.due || !checklist.active;
          return (
            <li key={position} className="flex items-start gap-2 border-b border-divider last:border-0">
              <label className={`flex min-h-11 min-w-0 flex-1 items-start gap-3 py-2.5 ${locked ? '' : 'cursor-pointer'}`}>
                <Checkbox className="mt-0.5 flex-none disabled:cursor-default" checked={Boolean(tick)} disabled={locked} onChange={(e) => onTick(position, e.target.checked)} />
                <span className="min-w-0">
                  <span className={`block break-words text-body ${tick ? 'text-ink-secondary' : 'text-ink'}`}>{step}</span>
                  {tick && (
                    <span className="text-label text-ink-muted">
                      {tick.by}, {clock(tick.at)}
                      {tick.note && ` · ${tick.note}`}
                    </span>
                  )}
                </span>
              </label>
              {!locked && !tick && (
                <IconButton variant="plain" className="mt-1 text-ink-muted" title="Tick with a note" aria-label={`Tick with a note: ${step}`} onClick={() => onNote(position)}>
                  <Lucide.MessageSquarePlus size={15} />
                </IconButton>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function PosChecklistsTab({ propertyId }: { propertyId: string }) {
  const { can } = useAuth();
  const mayWrite = can('pos.sop');
  /** Empty: today, as the server counts it. */
  const [date, setDate] = useState('');
  const { data: day, problem, reload } = useServer(`checklists:${propertyId}:${date}`, () => posSopApi.checklists(propertyId, date || undefined), 15_000);
  const [editing, setEditing] = useState<Checklist | null | undefined>(undefined);
  const [removing, setRemoving] = useState<Checklist | null>(null);
  const [noting, setNoting] = useState<{ checklist: Checklist; position: number } | null>(null);
  const today = !day || day.date === day.today;
  const shown = (day?.checklists ?? []).filter((checklist) => checklist.due || mayWrite).toSorted((a, b) => Number(b.due) - Number(a.due) || KINDS.findIndex((kind) => kind.id === a.kind) - KINDS.findIndex((kind) => kind.id === b.kind));
  const due = shown.filter((checklist) => checklist.due);

  const tick = async (checklist: Checklist, position: number, done: boolean, note?: string) => {
    await attempt(() => posSopApi.tick(propertyId, checklist.id, position, { done, ...(note ? { note } : {}) }));
    reload();
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Day">
            <TextField type="date" value={date || (day?.today ?? '')} max={day?.today} onChange={(e) => setDate(e.target.value === day?.today ? '' : e.target.value)} />
          </Field>
          {day && due.length > 0 && (
            <p className="pb-1.5 text-label text-ink-secondary">
              {due.filter((checklist) => checklist.ticks.length === checklist.steps.length).length} of {due.length} done
            </p>
          )}
        </div>
        {mayWrite && today && (
          <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setEditing(null)}>
            Add checklist
          </Button>
        )}
      </div>
      {problem && <OpsError message={problem} onRetry={reload} />}
      {!day && !problem && <p className="py-8 text-center text-label text-ink-muted">Loading the checklists…</p>}
      {day && shown.length === 0 && (
        <Empty icon={Lucide.ClipboardCheck} title={today ? 'No checklists for today' : 'No checklists on this day'} hint={mayWrite && today ? 'Add the first one, such as Kitchen opening. Staff tick its steps each day.' : 'Nothing was due.'} />
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {shown.map((checklist) => (
          <ChecklistCard
            key={checklist.id}
            checklist={checklist}
            today={today}
            mayWrite={mayWrite}
            onTick={(position, done) => void tick(checklist, position, done)}
            onNote={(position) => setNoting({ checklist, position })}
            onEdit={() => setEditing(checklist)}
            onRemove={() => setRemoving(checklist)}
          />
        ))}
      </div>
      {editing !== undefined && <ChecklistDialog propertyId={propertyId} checklist={editing} onClose={() => setEditing(undefined)} onSaved={reload} />}
      {removing && (
        <ConfirmDialog
          open
          danger
          onClose={() => setRemoving(null)}
          title={`Remove ${removing.title}?`}
          body="It is no longer asked for. The days it was done on stay."
          confirmLabel="Remove"
          onConfirm={async () => {
            await attempt(() => posSopApi.removeChecklist(propertyId, removing.id));
            reload();
          }}
        />
      )}
      {noting && (
        <PromptDialog
          open
          onClose={() => setNoting(null)}
          title="Tick with a note"
          subtitle={noting.checklist.steps[noting.position]}
          label="Note, such as a temperature"
          confirmLabel="Tick"
          onSubmit={(note) => tick(noting.checklist, noting.position, true, note.trim().slice(0, 200))}
        />
      )}
    </>
  );
}
