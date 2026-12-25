import * as Lucide from 'lucide-react';
import { Button } from '../ui/primitives';

/*
 * The frame every settings screen shares, whether it is a hotel's Settings tab or a platform setting the
 * Super Super Admin edits from the console: the breadcrumb, the screen header and the save bar.
 */

/**
 * Pinned to the bottom of the content while a form has unsaved edits, so Save is always in reach
 * on long forms and small screens. It disappears once the form is saved or discarded.
 */
export function UnsavedBar({
  dirty,
  saving,
  onSave,
  onDiscard,
  saveLabel = 'Save changes',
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
      className={`pms-animate-fade-up pms-dock sticky bottom-3 z-20 ${className}`}
    >
      <p className="flex items-center gap-2 text-body font-medium text-ink">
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
          icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : <Lucide.Save size={16} />}
        >
          {saving ? 'Saving…' : saveLabel}
        </Button>
      </div>
    </div>
  );
}
