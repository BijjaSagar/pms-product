import { useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../components/feedback/Skeleton';
import { Field } from '../../components/ui/controls';
import { Badge } from '../../components/ui/display';
import { OpsEmpty, OpsError, OpsHeader, FilterChips } from '../../components/ui/ops';
import type { ChipOption } from '../../components/ui/ops';
import { Modal } from '../../components/ui/overlays';
import { Button, SelectField, TextArea, TextField } from '../../components/ui/primitives';
import { displayError } from '../../services/errors';
import { ticketApi } from '../../services/ticketApi';
import type { NewTicketInput, Ticket, TicketDetail, TicketSeverity, TicketStatus } from '../../services/ticketApi';
import { useApiResource } from '../../services/useApiResource';
import type { BadgeTone } from '../../utils/status';
import { toast } from '../../utils/toast';
import { useAuth } from '../auth/AuthContext';

/** `desk`: the people who work tickets (the support desk, managers, and the platform owner watching). `raiser`: owners and staff. */
export type TicketMode = 'desk' | 'raiser';

type DeskTab = 'unassigned' | 'mine' | 'escalated' | 'resolved' | 'closed';
type RaiserTab = 'open' | 'answered' | 'closed';

const SEVERITIES: ReadonlyArray<{ value: TicketSeverity; label: string }> = [
  { value: 'LOW', label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];
const SEVERITY_TONE: Record<TicketSeverity, BadgeTone> = { LOW: 'neutral', NORMAL: 'info', HIGH: 'warning', URGENT: 'danger' };
const STATUS_TONE: Record<TicketStatus, BadgeTone> = { OPEN: 'info', ASSIGNED: 'info', ESCALATED: 'danger', RESOLVED: 'success', CLOSED: 'neutral' };
const STATUS_LABEL: Record<TicketStatus, string> = { OPEN: 'Open', ASSIGNED: 'Assigned', ESCALATED: 'Escalated', RESOLVED: 'Resolved', CLOSED: 'Closed' };

const label = (value: string, options: ReadonlyArray<{ value: string; label: string }>) => options.find((o) => o.value === value)?.label ?? value;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const isWaiting = (t: Ticket) => t.status === 'OPEN' || t.status === 'ESCALATED';

/** The ticket tabs, with what each holds. */
function deskTabs(tickets: Ticket[], me: string): ChipOption<DeskTab>[] {
  const count = (test: (t: Ticket) => boolean) => tickets.filter(test).length;
  return [
    { id: 'unassigned', label: 'Unassigned', count: count(isWaiting) },
    { id: 'mine', label: 'Mine', count: count((t) => t.assignee?.id === me && t.status === 'ASSIGNED') },
    { id: 'escalated', label: 'Escalated', count: count((t) => t.status === 'ESCALATED') },
    { id: 'resolved', label: 'Resolved', count: count((t) => t.status === 'RESOLVED') },
    { id: 'closed', label: 'Closed', count: count((t) => t.status === 'CLOSED') },
  ];
}
const deskFilter = (tab: DeskTab, me: string) => (t: Ticket): boolean =>
  tab === 'unassigned' ? isWaiting(t) : tab === 'mine' ? t.assignee?.id === me && t.status === 'ASSIGNED' : tab === 'escalated' ? t.status === 'ESCALATED' : tab === 'resolved' ? t.status === 'RESOLVED' : t.status === 'CLOSED';

function raiserTabs(tickets: Ticket[]): ChipOption<RaiserTab>[] {
  const count = (test: (t: Ticket) => boolean) => tickets.filter(test).length;
  return [
    { id: 'open', label: 'Open', count: count((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED') },
    { id: 'answered', label: 'Answered', count: count((t) => t.status === 'RESOLVED') },
    { id: 'closed', label: 'Closed', count: count((t) => t.status === 'CLOSED') },
  ];
}
const raiserFilter = (tab: RaiserTab) => (t: Ticket): boolean =>
  tab === 'open' ? t.status !== 'RESOLVED' && t.status !== 'CLOSED' : tab === 'answered' ? t.status === 'RESOLVED' : t.status === 'CLOSED';

/** A new ticket: what is wrong and how urgent. Owners can say which of their properties it is about. */
function RaiseDialog({ onClose, onRaised }: { onClose: () => void; onRaised: (ticket: Ticket) => void }) {
  const { me } = useAuth();
  const isOwner = me?.user.role === 'OWNER';
  const properties = me?.user.propertyMemberships ?? [];
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<TicketSeverity>('NORMAL');
  const [propertyId, setPropertyId] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = {
    subject: subject.trim().length < 3 ? 'Give the ticket a subject.' : undefined,
    description: description.trim().length < 5 ? 'Say what you need help with.' : undefined,
  };

  const save = async () => {
    setAttempted(true);
    if (errors.subject || errors.description) return;
    setSaving(true);
    setError(null);
    try {
      const input: NewTicketInput = { subject: subject.trim(), description: description.trim(), severity, ...(isOwner && propertyId ? { propertyId } : {}) };
      const ticket = await ticketApi.create(input);
      toast(`Ticket #${ticket.number} sent`, { detail: 'The support team will reply here.', tone: 'success' });
      onRaised(ticket);
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Raise a ticket"
      subtitle="Tell the support team what you need. Do not include guest details or passwords."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Send size={14} />}>
            {saving ? 'Sending…' : 'Send ticket'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 py-2 sm:grid-cols-2">
        <Field label="Subject" required error={attempted ? errors.subject : undefined} className="sm:col-span-2">
          <TextField autoFocus value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="How urgent is it?">
          <SelectField value={severity} onChange={(e) => setSeverity(e.target.value as TicketSeverity)}>
            {SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </SelectField>
        </Field>
        {isOwner && properties.length > 0 ? (
          <Field label="Property" hint="Leave it on the whole company if it is not about one hotel.">
            <SelectField value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">Whole company</option>
              {properties.map((m) => <option key={m.propertyId} value={m.propertyId}>{m.property.name}</option>)}
            </SelectField>
          </Field>
        ) : null}
        <Field label="What do you need help with?" required error={attempted ? errors.description : undefined} className="sm:col-span-2">
          <TextArea rows={5} value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text sm:col-span-2">{error}</p>
        ) : null}
      </div>
    </Modal>
  );
}

/** The answer a ticket is resolved with. The raiser reads it as a message. */
function ResolveDialog({ ticket, onClose, onDone }: { ticket: Ticket; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = note.trim().length < 3;

  const save = async () => {
    setAttempted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    try {
      await ticketApi.resolve(ticket.id, note.trim(), ticket.version);
      toast(`Ticket #${ticket.number} resolved`, { detail: 'The raiser has the answer and can close it.', tone: 'success' });
      onDone();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Resolve #${ticket.number}`}
      subtitle="This note is sent to the person who raised the ticket."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.CheckCheck size={14} />}>
            {saving ? 'Saving…' : 'Resolve ticket'}
          </Button>
        </>
      }
    >
      <div className="py-2">
        <Field label="Answer for the raiser" required error={attempted && invalid ? 'Write the answer the raiser will read.' : undefined}>
          <TextArea autoFocus rows={5} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="mt-3 rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text">{error}</p> : null}
      </div>
    </Modal>
  );
}

/** One ticket: who and where, the steps it has been through, the conversation, and what this person may do next. */
function TicketPanel({ id, mode, canAct, onChanged, onBack }: { id: string; mode: TicketMode; canAct: boolean; onChanged: () => void; onBack: () => void }) {
  const { me } = useAuth();
  const [revision, setRevision] = useState(0);
  const detail = useApiResource<TicketDetail>(() => ticketApi.get(id), [id, revision]);
  const [message, setMessage] = useState('');
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolving, setResolving] = useState(false);

  const ticket = detail.data;
  const refresh = () => {
    setRevision((r) => r + 1);
    onChanged();
  };
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      refresh();
    } catch (cause) {
      toast(displayError(cause), { tone: 'danger' });
      refresh();
    } finally {
      setBusy(false);
    }
  };

  if (detail.error && !ticket) return <OpsError message={detail.error} onRetry={detail.refresh} />;
  if (!ticket) return <CardSkeleton />;

  const working = ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED';
  const steps: Array<{ text: string; at: string | null }> = [
    { text: `Raised by ${ticket.raisedBy.name}`, at: ticket.createdAt },
    { text: 'First reply', at: ticket.firstResponseAt },
    { text: 'Escalated to the support desk', at: ticket.escalatedAt },
    { text: 'Resolved', at: ticket.resolvedAt },
    { text: 'Closed', at: ticket.closedAt },
  ];
  const send = async () => {
    const body = message.trim();
    if (!body) return;
    setBusy(true);
    try {
      await ticketApi.comment(ticket.id, body, internal);
      setMessage('');
      setInternal(false);
      refresh();
    } catch (cause) {
      toast(displayError(cause), { tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={`Ticket #${ticket.number}`} className="pms-card flex min-w-0 flex-col gap-4 p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-1 inline-flex cursor-pointer items-center gap-1 text-label font-semibold text-ink-secondary hover:text-ink lg:hidden">
            <Lucide.ArrowLeft size={14} aria-hidden="true" /> All tickets
          </button>
          <p className="tnum text-label font-semibold text-ink-secondary">#{ticket.number}</p>
          <h2 className="break-words text-title font-bold leading-snug text-ink">{ticket.subject}</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={SEVERITY_TONE[ticket.severity]} size="sm">{label(ticket.severity, SEVERITIES)}</Badge>
          <Badge tone={STATUS_TONE[ticket.status]} size="sm">{STATUS_LABEL[ticket.status]}</Badge>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-label sm:grid-cols-2">
        <div className="flex gap-1.5"><dt className="text-ink-secondary">Owner</dt><dd className="min-w-0 break-words font-semibold text-ink">{ticket.ownerName}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-secondary">Property</dt><dd className="min-w-0 break-words font-semibold text-ink">{ticket.propertyName ?? 'Whole company'}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-secondary">Raised by</dt><dd className="min-w-0 break-words font-semibold text-ink">{ticket.raisedBy.name}</dd></div>
        <div className="flex gap-1.5"><dt className="text-ink-secondary">Handled by</dt><dd className="min-w-0 break-words font-semibold text-ink">{ticket.assignee?.name ?? 'Nobody yet'}</dd></div>
      </dl>

      <p className="whitespace-pre-wrap break-words rounded-xl bg-soft p-3 text-body text-ink">{ticket.description}</p>

      <ol className="flex flex-col gap-1 text-label" aria-label="Steps so far">
        {steps.filter((s) => s.at).map((s) => (
          <li key={s.text} className="flex gap-2 text-ink-secondary">
            <Lucide.Check size={14} className="mt-0.5 flex-none text-success-text" aria-hidden="true" />
            <span className="min-w-0 flex-1">{s.text}</span>
            <span className="tnum flex-none">{when(s.at!)}</span>
          </li>
        ))}
      </ol>

      {mode === 'desk' && canAct && working ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy || ticket.assignee?.id === me?.user.id} icon={<Lucide.UserCheck size={14} />} onClick={() => void run(() => ticketApi.assign(ticket.id, ticket.version), 'Assigned to you')}>
            Assign to me
          </Button>
          {ticket.status !== 'ESCALATED' ? (
            <Button variant="secondary" disabled={busy} icon={<Lucide.ArrowUpCircle size={14} />} onClick={() => void run(() => ticketApi.escalate(ticket.id, ticket.version), 'Escalated to the support desk')}>
              Escalate
            </Button>
          ) : null}
          <Button variant="secondary" disabled={busy} icon={<Lucide.CheckCheck size={14} />} onClick={() => setResolving(true)}>Resolve</Button>
        </div>
      ) : null}
      {mode === 'raiser' && ticket.status === 'RESOLVED' ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success-border bg-success-bg p-3">
          <p className="min-w-0 flex-1 text-label text-success-text">The support team has answered. If that solves it, close the ticket; if not, raise a new one.</p>
          <Button variant="primary" disabled={busy} icon={<Lucide.CheckCheck size={14} />} onClick={() => void run(() => ticketApi.close(ticket.id, ticket.version), `Ticket #${ticket.number} closed`)}>
            Confirm and close
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="text-label font-bold uppercase tracking-wide text-ink-secondary">Conversation</h3>
        {ticket.comments.length === 0 ? <p className="text-label text-ink-secondary">No messages yet.</p> : null}
        <ul className="flex flex-col gap-2">
          {ticket.comments.map((c) => (
            <li key={c.id} className={`rounded-xl border p-3 ${c.internal ? 'border-warning-border bg-warning-bg' : 'border-border bg-surface'}`}>
              <p className="flex flex-wrap items-center gap-x-2 text-label text-ink-secondary">
                <span className="font-semibold text-ink">{c.authorName}</span>
                {c.internal ? <span className="font-semibold text-warning-text">Internal note</span> : null}
                <span className="tnum">{when(c.createdAt)}</span>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-body text-ink">{c.body}</p>
            </li>
          ))}
        </ul>
      </div>

      {ticket.status !== 'CLOSED' && (mode === 'raiser' || canAct) ? (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <TextArea rows={3} value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} aria-label="Write a message" placeholder="Write a message…" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {mode === 'desk' ? (
              <label className="inline-flex cursor-pointer items-center gap-2 text-label text-ink-secondary">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                Internal note (the raiser will not see it)
              </label>
            ) : <span />}
            <Button variant="primary" disabled={busy || message.trim().length === 0} icon={<Lucide.Send size={14} />} onClick={() => void send()}>Send</Button>
          </div>
        </div>
      ) : null}
      {mode === 'desk' ? <p className="text-micro text-ink-secondary">Tickets show the property and owner names only. No reservation or guest data is shown here.</p> : null}

      {resolving ? <ResolveDialog ticket={ticket} onClose={() => setResolving(false)} onDone={() => { setResolving(false); refresh(); }} /> : null}
    </section>
  );
}

/**
 * Support tickets: a list on the left, the open ticket on the right (one at a time on a phone). The same screen serves
 * everyone, with different tabs and actions: the people who work tickets (`desk`, read only for the platform owner)
 * and the owners and staff who raise them (`raiser`).
 */
export function TicketWorkspace({ mode, onChanged }: { mode: TicketMode; /** Called after any change, so a badge elsewhere can be read again. */ onChanged?: () => void }) {
  const { me } = useAuth();
  const meId = me?.user.id ?? '';
  const canAct = me?.user.role === 'SUPPORT' || me?.user.role === 'RM';
  const tickets = useApiResource(() => ticketApi.list(), []);
  const [deskTab, setDeskTab] = useState<DeskTab>('unassigned');
  const [raiserTab, setRaiserTab] = useState<RaiserTab>('open');
  const [selected, setSelected] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);

  const all = useMemo(() => tickets.data ?? [], [tickets.data]);
  const chips = mode === 'desk' ? deskTabs(all, meId) : raiserTabs(all);
  const visible = all.filter(mode === 'desk' ? deskFilter(deskTab, meId) : raiserFilter(raiserTab));
  const reload = () => {
    tickets.refresh();
    onChanged?.();
  };

  return (
    <div className="pms-page">
      <OpsHeader
        title={mode === 'desk' ? 'Support tickets' : 'Support'}
        subtitle={mode === 'desk' ? 'Requests from owners and their teams' : 'Ask the support team for help, and follow your tickets'}
        action={mode === 'raiser' ? <Button variant="primary" icon={<Lucide.Plus size={14} />} onClick={() => setRaising(true)}>Raise a ticket</Button> : undefined}
      />
      {tickets.error && !tickets.data ? <OpsError message={tickets.error} onRetry={tickets.refresh} /> : null}
      {mode === 'desk' ? (
        <FilterChips label="Ticket queue" options={chips as ChipOption<DeskTab>[]} value={deskTab} onChange={(tab) => { setDeskTab(tab); setSelected(null); }} />
      ) : (
        <FilterChips label="Your tickets" options={chips as ChipOption<RaiserTab>[]} value={raiserTab} onChange={(tab) => { setRaiserTab(tab); setSelected(null); }} />
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
        <div className={selected ? 'hidden min-w-0 lg:block' : 'min-w-0'}>
          {tickets.initialLoading ? <CardSkeleton /> : visible.length === 0 ? (
            <OpsEmpty icon={Lucide.LifeBuoy} title={all.length === 0 ? 'No tickets yet' : 'Nothing here'} hint={mode === 'raiser' && all.length === 0 ? 'Raise a ticket when you need help from the support team.' : 'Tickets that match this tab will appear here.'} />
          ) : (
            <ul aria-label="Tickets" className="flex flex-col gap-2">
              {visible.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={selected === t.id}
                    onClick={() => setSelected(t.id)}
                    className={`pms-card flex w-full min-w-0 cursor-pointer flex-col gap-1 p-3 text-left transition-colors hover:bg-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] ${selected === t.id ? 'ring-2 ring-[var(--color-primary)]' : ''}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="tnum text-label font-semibold text-ink-secondary">#{t.number}</span>
                      <span className="flex gap-1.5">
                        <Badge tone={SEVERITY_TONE[t.severity]} size="sm">{label(t.severity, SEVERITIES)}</Badge>
                        <Badge tone={STATUS_TONE[t.status]} size="sm">{STATUS_LABEL[t.status]}</Badge>
                      </span>
                    </span>
                    <span className="break-words text-body font-semibold text-ink">{t.subject}</span>
                    <span className="break-words text-label text-ink-secondary">{mode === 'desk' ? `${t.ownerName}${t.propertyName ? ` · ${t.propertyName}` : ''}` : (t.propertyName ?? 'Whole company')} · {when(t.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={selected ? 'min-w-0' : 'hidden min-w-0 lg:block'}>
          {selected ? (
            <TicketPanel key={selected} id={selected} mode={mode} canAct={canAct} onChanged={reload} onBack={() => setSelected(null)} />
          ) : (
            <OpsEmpty icon={Lucide.MessagesSquare} title="Choose a ticket" hint="Its details and conversation open here." />
          )}
        </div>
      </div>

      {raising ? <RaiseDialog onClose={() => setRaising(false)} onRaised={(t) => { setRaising(false); setRaiserTab('open'); setSelected(t.id); reload(); }} /> : null}
    </div>
  );
}
