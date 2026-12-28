import type { ReactNode } from 'react';
import { Switch } from '../../../../shared/components/ui/controls';
import { Button } from '../../../../shared/components/ui/primitives';

/** One titled group of the form. */
export function FormSection({ title, action, error, children }: { title: string; action?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <section className="pms-panel flex min-w-0 flex-col gap-2" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-body font-semibold text-ink">{title}</h3>
        {action}
      </div>
      {children}
      {error ? <p role="alert" className="text-label font-medium text-danger-text">{error}</p> : null}
    </section>
  );
}

/** One of several things of which any number can be on. */
export function ToggleChip({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: string }) {
  return (
    <Button
      variant="bare" type="button" aria-pressed={on} onClick={onToggle}
      className={`min-h-(--control-h) cursor-pointer rounded-control border px-2 text-label font-medium transition-colors ${
        on ? 'border-primary bg-primary/5 text-primary' : 'border-border bg-surface text-ink-secondary hover:bg-subtle'
      }`}
    >
      {children}
    </Button>
  );
}

/** A setting with a switch. What it needs is asked under it only while it is on. */
export function SettingRow({ title, text, on, onChange, error, children }: {
  title: string; text: string; on: boolean; onChange: (on: boolean) => void; error?: string; children?: ReactNode;
}) {
  return (
    <li className="min-w-0 border-t border-hairline py-2">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-body font-medium text-ink">{title}</p>
          <p className="text-label text-ink-secondary">{text}</p>
        </div>
        <Switch label={title} checked={on} onChange={onChange} />
      </div>
      {on && children ? <div className="mt-2 flex flex-wrap items-center gap-2 text-body text-ink">{children}</div> : null}
      {on && error ? <p role="alert" className="mt-1 text-label font-medium text-danger-text">{error}</p> : null}
    </li>
  );
}
