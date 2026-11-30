import * as Lucide from 'lucide-react';
import { Modal } from './overlays';
import { Button } from './primitives';
import { toast } from '../../utils/toast';

/** "ABCD-1234-EFGH-5678" as its four groups. */
const groupsOf = (key: string) => key.split('-');

/**
 * Shows a newly issued activation key, once. The server keeps only a hash, so closing this is the last chance to
 * copy it. It is handed to the owner outside Hotel PMX.
 */
export function ActivationKeyDialog({
  issued,
  onClose,
}: {
  issued: { propertyName: string; ownerName: string; key: string; expiresAt: string } | null;
  onClose: () => void;
}) {
  if (!issued) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issued.key);
      toast('Key copied', { detail: `Give it to ${issued.ownerName} in person, by phone or by message.`, tone: 'success' });
    } catch {
      // Stay open so the key can still be copied by hand.
      toast('Could not copy', { detail: 'Select the key and copy it by hand.', tone: 'warning' });
    }
  };

  const expires = new Date(issued.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Modal
      open
      onClose={onClose}
      title="Activation key"
      subtitle={`For ${issued.propertyName} (${issued.ownerName}). This key is shown only now.`}
      footer={
        <>
          <Button variant="secondary" onClick={() => void copy()} icon={<Lucide.Copy size={14} />}>
            Copy key
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5 py-2">
        <div role="group" aria-label={`Activation key ${issued.key}`} className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border bg-muted-surface px-3 py-4">
          {groupsOf(issued.key).map((group, index) => (
            <code key={index} className="select-all rounded-lg border border-border bg-surface px-3 py-2 font-mono text-disp2 font-bold tracking-[0.18em] text-ink">
              {group}
            </code>
          ))}
        </div>
        <p className="pms-helper">
          Give this key to the owner. They enter it on the Properties screen to switch the property on. It works once and stops working on {expires}. If it is lost,
          issue a new one: the old key then stops working.
        </p>
      </div>
    </Modal>
  );
}
