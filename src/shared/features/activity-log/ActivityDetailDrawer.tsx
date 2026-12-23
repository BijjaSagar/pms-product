import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Drawer } from '../../components/ui/overlays';
import { Button } from '../../components/ui/primitives';
import { toast } from '../../utils/toast';
import type { ActivityEntry } from '../../services/activityApi';
import { deviceLabel, fieldName, fullStamp, readableDetail, roleName, showValue } from './activityMeta';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 py-2">
      <dt className="text-label text-ink-secondary">{label}</dt>
      <dd className="min-w-0 break-words text-label text-ink">{children}</dd>
    </div>
  );
}

/** A recorded value; long ones scroll inside themselves rather than stretch the panel. */
function Value({ value, muted = false }: { value: unknown; muted?: boolean }) {
  return <pre className={`max-h-48 overflow-auto whitespace-pre-wrap break-words font-sans text-label ${muted ? 'text-ink-secondary' : 'text-ink'}`}>{showValue(value)}</pre>;
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('Could not copy', 'Your browser blocked access to the clipboard.');
  }
}

/** One log entry in a side panel: what happened first, and the technical particulars folded away below. */
export function ActivityDetailDrawer({ entry, onClose }: { entry: ActivityEntry | null; onClose: () => void }) {
  if (!entry) return null;
  const { changes, facts } = readableDetail(entry.detail);
  const device = deviceLabel(entry.userAgent);
  const ids: Array<[string, string | null]> = [['Action', entry.action], ['Record ID', entry.targetId], ['Request ID', entry.requestId], ['Entry ID', entry.id]];

  return (
    <Drawer open onClose={onClose} title={entry.summary} subtitle={entry.subject ?? undefined}>
      <div className="flex flex-col gap-6">
        <dl className="divide-y divide-divider">
          <Row label="Who">
            {entry.actor.name} <span className="text-ink-secondary">· {roleName(entry.actor.role)}</span>
          </Row>
          <Row label="When">{fullStamp(entry.createdAt)}</Row>
          {entry.property ? <Row label="Property">{entry.property.name}</Row> : null}
          {entry.owner ? <Row label="Owner">{entry.owner.name}</Row> : null}
          {entry.result === 'failure' ? (
            <Row label="Result">
              <span className="font-semibold text-danger-text">Did not go through</span>
            </Row>
          ) : null}
          {device || entry.ipAddress ? <Row label="From">{[device, entry.ipAddress].filter(Boolean).join(' · ')}</Row> : null}
        </dl>

        {changes.length > 0 ? (
          <section aria-label="What changed">
            <h3 className="mb-1 text-body font-semibold text-ink">What changed</h3>
            <dl className="divide-y divide-divider">
              {changes.map((change) => (
                <div key={change.field} className="py-2.5">
                  <dt className="text-label text-ink-secondary">{fieldName(change.field)}</dt>
                  <dd className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
                    <Value value={change.before} muted />
                    <Lucide.ArrowRight size={13} aria-label="became" className="mt-0.5 text-ink-muted" />
                    <Value value={change.after} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        {facts.length > 0 ? (
          <section aria-label="Details">
            <h3 className="mb-1 text-body font-semibold text-ink">Details</h3>
            <dl className="divide-y divide-divider">
              {facts.map(([key, value]) => (
                <Row key={key} label={fieldName(key)}>
                  <Value value={value} />
                </Row>
              ))}
            </dl>
          </section>
        ) : null}

        <details className="border-t border-divider pt-3">
          <summary className="cursor-pointer text-label font-semibold text-ink-secondary hover:text-ink">Technical details</summary>
          <dl className="mt-2">
            {ids.map(([label, value]) =>
              value ? (
                <Row key={label} label={label}>
                  <span className="break-all font-mono">{value}</span>
                </Row>
              ) : null,
            )}
          </dl>
          {entry.detail ? (
            <pre className="mt-2 max-h-72 overflow-auto rounded-xl border border-border bg-page p-3 font-mono text-label text-ink">{JSON.stringify(entry.detail, null, 2)}</pre>
          ) : null}
          <div className="mt-3">
            <Button variant="secondary" icon={<Lucide.Copy size={13} />} onClick={() => copy(JSON.stringify(entry, null, 2), 'Entry')}>
              Copy all
            </Button>
          </div>
        </details>
      </div>
    </Drawer>
  );
}
