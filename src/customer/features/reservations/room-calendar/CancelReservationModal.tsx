import { useState } from 'react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { Button, FieldLabel, TextArea } from '../../../../shared/components/ui/primitives';
import type { CalendarReservation } from './types';

/** Asks for the reason before a booking opened from the room calendar is cancelled. */
export function CancelReservationModal({
  reservation,
  saving,
  onConfirm,
  onClose,
}: {
  reservation: CalendarReservation;
  saving: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title="Cancel booking?"
      subtitle={`${reservation.guestName} · Room ${reservation.roomNumber} · ${reservation.checkInDate} → ${reservation.checkOutDate}`}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            Keep booking
          </Button>
          <Button variant="danger" disabled={saving || !reason.trim()} onClick={() => onConfirm(reason.trim())}>
            {saving ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="cancel-reason">Why is this booking being cancelled?</FieldLabel>
        <TextArea
          id="cancel-reason"
          rows={4}
          autoFocus
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Guest changed plans"
        />
        <p className="text-label text-ink-secondary">The room is freed for these dates. This cannot be undone.</p>
      </div>
    </Modal>
  );
}
