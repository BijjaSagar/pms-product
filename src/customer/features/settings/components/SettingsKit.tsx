import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button, Checkbox } from '../../../../shared/components/ui/primitives';
import { Card, CardTitle } from '../../../../shared/components/ui/display';

/*
 * Shared building blocks for every Settings screen, so headers, form grids, toggles,
 * notices and the save bar look and behave the same everywhere. Colours and type sizes
 * come from the theme tokens and the type ladder in index.css.
 */

/** Two columns from tablet up, one on phones. Wide fields set `sm:col-span-2` themselves. */
export function FormGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2 ${className}`}>{children}</div>;
}

/** A titled card whose body is a responsive two-column form. */
export function FormSection({
  id,
  icon,
  title,
  subtitle,
  children,
}: {
  /** Anchor for in-page jump links. */
  id?: string;
  icon: Lucide.LucideIcon;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div id={id} className="min-w-0 scroll-mt-4">
      <Card>
        <CardTitle icon={icon} title={title} subtitle={subtitle} />
        <FormGrid>{children}</FormGrid>
      </Card>
    </div>
  );
}

/** A checkbox row with a title and an optional explanation; the whole row is the click target. */
export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
  className = '',
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface p-3 transition-colors hover:bg-hover-surface has-[:checked]:border-primary/40 has-[:checked]:bg-primary/5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-70 ${className}`}
    >
      <Checkbox
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 flex-none"
      />
      <span className="min-w-0">
        <span className="block text-body font-semibold leading-snug text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-label text-ink-secondary">{description}</span> : null}
      </span>
    </label>
  );
}

/** Shown on forms a non-administrator can read but not change. */
export function ReadOnlyNotice({ what }: { what: string }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg p-3 text-label text-info-text"
    >
      <Lucide.Lock size={15} className="mt-px flex-none" aria-hidden="true" />
      <span>Only administrators can change {what}. You can view the current values.</span>
    </div>
  );
}

/** Said above every control whose changes the server does not keep yet. */
export function NotStoredNote() {
  return (
    <p role="note" className="rounded-control border border-warning-border bg-warning-bg px-3 py-2 text-label font-semibold text-warning-text">
      Not connected yet: what you change here lasts only until you reload, and other people do not see it.
    </p>
  );
}

export function NoPropertyState() {
  return (
    <div className="pms-card flex flex-col items-center gap-2 p-10 text-center">
      <Lucide.Building2 size={28} className="text-ink-muted" aria-hidden="true" />
      <p className="text-body font-semibold text-ink">No property selected</p>
      <p className="text-label text-ink-secondary">Choose a property from the header to manage its settings.</p>
    </div>
  );
}

export function ComingSoon({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="pms-card flex flex-col items-center gap-3 p-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Lucide.Sliders size={26} aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-disp2 font-bold text-ink">{title}</h1>
        <p className="mx-auto mt-1 max-w-md text-body text-ink-secondary">
          This section is not available yet. It will appear here once it is ready.
        </p>
      </div>
      <Button variant="secondary" onClick={onBack} icon={<Lucide.ArrowLeft size={14} />}>
        Back to Property Details
      </Button>
    </div>
  );
}
