import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button, Checkbox } from '../../../../shared/components/ui/primitives';
import { Card, CardTitle } from '../../../../shared/components/ui/display';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { OpsEmpty } from '../../../../shared/components/ui/ops';

/*
 * Shared building blocks for every Settings screen, so headers, form grids, toggles,
 * notices and the save bar look and behave the same everywhere. Colours and type sizes
 * come from the theme tokens and the type ladder in index.css.
 */

/** Two columns from tablet up, one on phones. Wide fields set `sm:col-span-2` themselves. */
export function FormGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 gap-x-2 gap-y-2 sm:grid-cols-2 ${className}`}>{children}</div>;
}

/** A titled card whose body is a responsive two-column form. */
export function FormSection({
  id,
  title,
  subtitle,
  children,
}: {
  /** Anchor for in-page jump links. */
  id?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Card id={id} className="min-w-0 scroll-mt-4">
      <CardTitle title={title} subtitle={subtitle} />
      <FormGrid>{children}</FormGrid>
    </Card>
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
    <Checkbox
      label={label}
      description={description}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className={`pms-toggle-row ${className}`}
    />
  );
}

/** Shown on forms a non-administrator can read but not change. */
export function ReadOnlyNotice({ what }: { what: string }) {
  return (
    <div
      role="note"
      className="pms-notice pms-notice-info flex items-start gap-2"
    >
      <Lucide.Lock size={16} className="mt-px flex-none" aria-hidden="true" />
      <span>Only administrators can change {what}. You can view the current values.</span>
    </div>
  );
}

/** Said above every control whose changes the server does not keep yet. */
export function NotStoredNote() {
  return (
    <p role="note" className="pms-notice pms-notice-warning font-medium">
      Not connected yet: what you change here lasts only until you reload, and other people do not see it.
    </p>
  );
}

export function NoPropertyState() {
  return (
    <Card className="flex flex-col items-center gap-2 p-6 text-center">
      <Lucide.Building2 size={28} className="text-ink-secondary" aria-hidden="true" />
      <p className="text-body font-medium text-ink">No property selected</p>
      <p className="text-label text-ink-secondary">Choose a property from the header to manage its settings.</p>
    </Card>
  );
}

export function ComingSoon({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="pms-page">
      <PageHeader
        title={title}
        action={<Button variant="secondary" onClick={onBack} icon={<Lucide.ArrowLeft size={16} />}>Back to property details</Button>}
      />
      <OpsEmpty icon={Lucide.Sliders} title="Not available yet" hint="This section will appear here once it is ready" />
    </div>
  );
}
