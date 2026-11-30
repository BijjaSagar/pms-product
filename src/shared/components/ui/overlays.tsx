import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { lockAppScroll } from '../../lib/scrollLock';
import { Backdrop, Button, TextField } from './primitives';

/** What had focus the last time it was outside every dialog: where focus goes back to when a dialog closes. */
let lastFocusedOutsideDialog: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest('[role="dialog"]')) lastFocusedOutsideDialog = target;
    },
    true,
  );
}

/** Open overlays, newest last: Escape closes only the one on top. */
const escStack: symbol[] = [];

/** Closes the overlay on Escape while it is open and on top of any others. */
function useEsc(onClose: () => void, open: boolean) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const id = Symbol('overlay');
    escStack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escStack[escStack.length - 1] === id) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      escStack.splice(escStack.indexOf(id), 1);
    };
  }, [open]);
}

/**
 * Locks background scrolling while a dialog is open, restoring it on close.
 *
 * The shell scrolls inside `[data-app-scroll]`, so the shared helper locks
 * that region as well as the root/body. Its `scrollbar-gutter: stable` keeps
 * the scrollbar space reserved, so nothing shifts when the bar disappears.
 */
function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    return lockAppScroll();
  }, [locked]);
}

/**
 * Focuses the dialog panel on open and restores focus to the trigger on close.
 * The ref must be attached to an element with tabIndex={-1}.
 */
function useDialogFocus<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    // The opener is the last thing focused outside any dialog. An input inside that asked for focus (autoFocus) has
    // already taken it by now, so `document.activeElement` can no longer tell us where to return to.
    const opener = lastFocusedOutsideDialog;
    const panel = ref.current;
    // The panel takes focus only when nothing inside it did, so autoFocus on a field keeps working.
    if (!panel?.contains(document.activeElement)) panel?.focus({ preventScroll: true });
    return () => {
      // Only a dialog that has really left the page hands focus back. In development React runs this cleanup
      // once straight after opening while the panel is still there, and moving focus then would undo autoFocus.
      if (panel?.isConnected) return;
      opener?.focus?.({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

function ScrimBackdrop({ onClose, label }: { onClose: () => void; label: string }) {
  return (
    <Backdrop
      type="button"
      aria-label={label}
      onClick={onClose}
      
      style={{ background: 'var(--color-scrim)' }}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
  xl,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Extra large: for dialogs that hold tabs and tables. */
  xl?: boolean;
}) {
  useEsc(onClose, open);
  useScrollLock(open);
  const panelRef = useDialogFocus<HTMLDivElement>(open);
  if (!open) return null;
  // Portaled to document.body so no transformed or overflow-clipped ancestor
  // (e.g. the animated main container) can reposition or clip the dialog.
  return createPortal(
    <div className="pms-overlay-enter fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <ScrimBackdrop onClose={onClose} label="Close dialog" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`pms-animate-pop relative my-auto flex max-h-[92dvh] w-full max-w-[calc(100vw-2rem)] flex-col border ${xl ? 'sm:max-w-[1100px]' : wide ? 'sm:max-w-[780px]' : 'sm:max-w-[540px]'}`}
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          borderRadius: 'var(--radius-modal)',
          boxShadow: 'var(--shadow-2xl)',
          overflow: 'hidden',
        }}
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-1" style={{ background: 'linear-gradient(90deg, var(--color-primary), var(--color-soft))' }} />
        <div className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-5 border-border" style={{ background: 'color-mix(in srgb, var(--color-muted-surface) 48%, var(--color-surface))' }}>
          <div className="min-w-0">
            <h2 className="pms-section-title truncate">{title}</h2>
            {subtitle ? <p className="pms-helper mt-0.5 text-pretty">{subtitle}</p> : null}
          </div>
          <Button variant="secondary" type="button" onClick={onClose} className="flex w-9 !px-0 items-center justify-center" aria-label="Close dialog">
            <Lucide.X size={18} className="shrink-0" />
          </Button>
        </div>
        <div className="overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="flex justify-end gap-2 border-t px-4 py-3 sm:px-5 border-border">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the scrolling content, for the panel's main actions. */
  footer?: ReactNode;
}) {
  useEsc(onClose, open);
  useScrollLock(open);
  const panelRef = useDialogFocus<HTMLElement>(open);
  if (!open) return null;
  return createPortal(
    <div className="pms-overlay-enter fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <ScrimBackdrop onClose={onClose} label="Close panel" />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="absolute right-0 top-0 flex h-full w-full flex-col border-l sm:max-w-[520px] bg-surface border-border"
        style={{ boxShadow: 'var(--shadow-2xl)', maxWidth: 'min(520px, 100vw)' }}
      >
        <div className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-5 border-border" style={{ background: 'color-mix(in srgb, var(--color-muted-surface) 48%, var(--color-surface))' }}>
          <div className="min-w-0">
            <h2 className="pms-section-title truncate">{title}</h2>
            {subtitle ? <p className="pms-helper mt-0.5 text-pretty">{subtitle}</p> : null}
          </div>
          <Button variant="secondary" type="button" onClick={onClose} className="flex w-9 !px-0 items-center justify-center" aria-label="Close panel">
            <Lucide.X size={18} className="shrink-0" />
          </Button>
        </div>
        <div className={`flex-1 overflow-y-auto px-4 py-4 sm:px-5 ${footer ? '' : 'pms-safe-bottom'}`}>{children}</div>
        {footer ? (
          <div className="pms-safe-bottom flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-5">{footer}</div>
        ) : null}
      </aside>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  danger,
  note,
  busy,
  autoClose = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<unknown>;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  note?: string;
  busy?: boolean;
  autoClose?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy} className="disabled:opacity-50">
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'}
            type="button"
            disabled={busy}
            onClick={() => {
              void onConfirm();
              if (autoClose) onClose();
            }}
            className="disabled:opacity-50"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-body text-ink-secondary">
        {body}
      </p>
      {note ? <p className="pms-helper mt-2">{note}</p> : null}
    </Modal>
  );
}

export function PromptDialog({
  open,
  onClose,
  onSubmit,
  title,
  subtitle,
  label,
  defaultValue = '',
  placeholder = '',
  confirmLabel = 'Submit',
  danger = false,
  inputType = 'text',
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (value: string) => void | Promise<unknown>;
  title: string;
  subtitle?: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  inputType?: 'text' | 'number' | 'date';
}) {
  const [prevTrack, setPrevTrack] = useState({ open, defaultValue });
  const [val, setVal] = useState(defaultValue);

  if (prevTrack.open !== open || prevTrack.defaultValue !== defaultValue) {
    setPrevTrack({ open, defaultValue });
    if (open) {
      setVal(defaultValue);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} >
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'}
            type="button"
            onClick={() => {
              void onSubmit(val);
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit(val);
          onClose();
        }}
        className="flex flex-col gap-2"
      >
        {label ? <span className="pms-label">{label}</span> : null}
        <TextField
          type={inputType}
          autoFocus
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={placeholder}
          className="w-full"
        />
      </form>
    </Modal>
  );
}


