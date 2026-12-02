import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../ui/primitives';

/*
 * The frame every settings screen shares, whether it is a hotel's Settings tab or a platform setting the
 * Super Super Admin edits from the console: the breadcrumb, the screen header and the save bar.
 */

/** "Settings › group › section", shown from the large breakpoint up where there is room for it. */
export function SettingsBreadcrumb({ group, item }: { group?: string; item?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-label text-ink-muted lg:flex">
      <span>Settings</span>
      <Lucide.ChevronRight size={12} aria-hidden="true" />
      <span>{group}</span>
      <Lucide.ChevronRight size={12} aria-hidden="true" />
      <span className="font-semibold text-ink-secondary" aria-current="page">
        {item}
      </span>
    </nav>
  );
}

/** Header of a screen that holds several cards: one title line, one description, optional actions. */
export function SettingsHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-disp2 font-bold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-0.5 text-label text-ink-secondary">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-none flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

/**
 * Pinned to the bottom of the content while a form has unsaved edits, so Save is always in reach
 * on long forms and small screens. It disappears once the form is saved or discarded.
 */
export function UnsavedBar({
  dirty,
  saving,
  onSave,
  onDiscard,
  saveLabel = 'Save Changes',
  className = '',
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  saveLabel?: string;
  /** Layout classes such as `order-last`. */
  className?: string;
}) {
  if (!dirty) return null;
  return (
    <div
      role="region"
      aria-label="Unsaved changes"
      className={`pms-animate-fade-up sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface px-4 py-3 shadow-lg ${className}`}
    >
      <p className="flex items-center gap-2 text-body font-semibold text-ink">
        <span className="h-2 w-2 flex-none rounded-full bg-warning-text" aria-hidden="true" />
        You have unsaved changes
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={onDiscard} disabled={saving}>
          Discard
        </Button>
        <Button
          variant="primary"
          onClick={onSave}
          disabled={saving}
          icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Save size={14} />}
        >
          {saving ? 'Saving…' : saveLabel}
        </Button>
      </div>
    </div>
  );
}
