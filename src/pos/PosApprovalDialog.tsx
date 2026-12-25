import { useState } from 'react';
import { Field } from '../shared/components/ui/controls';
import { Modal } from '../shared/components/ui/overlays';
import { Button, SelectField, TextField } from '../shared/components/ui/primitives';
import type { PosApproval } from '../shared/services/posApi';
import { usePos } from './posContext';

interface Props {
  title: string;
  /** Whether the signed-in person may do this without anyone's PIN. */
  own: boolean;
  initialReason?: string;
  /** Does it; true closes the box. */
  onConfirm: (reason: string, approval?: PosApproval) => Promise<boolean>;
  /** Leaves it for a manager to answer from their own screen. */
  onAsk?: (reason: string) => Promise<boolean>;
  onClose: () => void;
}

/** The reason for something a manager must allow, and their PIN when the person at the screen may not. */
export function ApprovalDialog({ title, own, initialReason = '', onConfirm, onAsk, onClose }: Props) {
  const { approvers } = usePos();
  const [reason, setReason] = useState(initialReason);
  const [approverId, setApproverId] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const approver = approverId || (approvers.length === 1 ? approvers[0].id : '');
  const said = reason.trim();
  const ready = !busy && said !== '' && (own || (approver !== '' && /^\d{4,6}$/.test(pin)));

  const run = (work: Promise<boolean>) => {
    setBusy(true);
    void work.then((done) => {
      setBusy(false);
      setPin('');
      if (done) onClose();
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {onAsk && !own && (
            <Button variant="secondary" disabled={busy || !said} onClick={() => run(onAsk(said))}>
              Send to manager
            </Button>
          )}
          <Button variant="primary" disabled={!ready} onClick={() => run(onConfirm(said, own ? undefined : { approverId: approver, pin }))}>
            {own ? 'Confirm' : 'Approve with PIN'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 py-2">
        <Field label="Reason">
          <TextField autoFocus value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {!own &&
          (approvers.length === 0 ? (
            <p className="text-label text-ink-secondary">No manager has set a PIN yet. They set one under Approvals and Day Close.</p>
          ) : (
            <>
              <Field label="Manager">
                <SelectField value={approver} onChange={(e) => setApproverId(e.target.value)}>
                  <option value="">Choose the manager</option>
                  {approvers.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Manager's PIN">
                <TextField type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
              </Field>
            </>
          ))}
      </div>
    </Modal>
  );
}
