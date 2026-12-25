import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Drawer as AstryxDrawer, DrawerHeader } from '@astryxdesign/core/Drawer';
import { Button, TextField } from './primitives';

/*
 * Dialogs and side panels, built on Astryx. The library keeps focus inside, closes only the top one on Escape,
 * stops the page behind from scrolling and gives focus back. A closed one leaves the page, so its form starts fresh.
 * They are drawn on the body: one opened from a table row must not take on the row's small sizes.
 */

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
  if (!open) return null;
  return createPortal(
    <Dialog
      isOpen
      onOpenChange={onClose}
      aria-label={title}
      width={`min(${xl ? 1100 : wide ? 780 : 540}px, calc(100vw - 1.5rem))`}
      maxHeight="92dvh"
      padding={0}
      className="pms-dialog"
    >
      <DialogHeader title={title} subtitle={subtitle} onOpenChange={onClose} hasDivider className="pms-dialog-head" />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>
      {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">{footer}</div> : null}
    </Dialog>,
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
  if (!open) return null;
  return createPortal(
    <AstryxDrawer isOpen onOpenChange={onClose} label={title} side="end" width="min(520px, 100vw)" padding={0} className="pms-dialog">
      <DrawerHeader title={title} subtitle={subtitle} onOpenChange={onClose} hasDivider className="pms-dialog-head" />
      <div className={`min-h-0 flex-1 overflow-y-auto px-4 py-3 ${footer ? '' : 'pms-safe-bottom'}`}>{children}</div>
      {footer ? <div className="pms-safe-bottom flex flex-wrap justify-end gap-2 border-t border-border px-4 pt-3">{footer}</div> : null}
    </AstryxDrawer>,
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
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'}
            type="button"
            disabled={busy}
            onClick={() => {
              void onConfirm();
              if (autoClose) onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-body text-ink-secondary">
        {body}
      </p>
      {note ? <p className="pms-helper mt-1">{note}</p> : null}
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
        className="flex flex-col gap-1"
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


