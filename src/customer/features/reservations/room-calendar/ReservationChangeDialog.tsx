import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import * as Lucide from 'lucide-react';
import type { ProposedReservationChange } from './types';
import { roomTypeStyle } from './calendarData';
import { RoomTag } from '../../../../shared/components/ui/RoomTag';
import { lockAppScroll } from '../../../../shared/lib/scrollLock';
import { Button, IconButton } from '../../../../shared/components/ui/primitives';
import { showRange } from '../../../../shared/utils/date';

interface Props {
  change: ProposedReservationChange | null;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
  isSaving: boolean;
}

export function ReservationChangeDialog({
  change,
  onConfirm,
  onCancel,
  isSaving,
}: Props) {
  // Lock background scroll when modal is active
  useEffect(() => {
    if (!change) return;
    const releaseScroll = lockAppScroll();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      releaseScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [change, isSaving, onCancel]);

  if (!change) return null;

  const {
    reservation,
    originalRoom,
    proposedRoom,
    originalCheckIn,
    proposedCheckIn,
    originalCheckOut,
    proposedCheckOut,
    originalNights,
    proposedNights,
    originalTotal,
    proposedTotal,
    priceDifference,
    type,
  } = change;

  const isRoomChanged = originalRoom.id !== proposedRoom.id;
  const isDatesChanged =
    originalCheckIn !== proposedCheckIn || originalCheckOut !== proposedCheckOut;

  const origTypeConfig = roomTypeStyle(originalRoom.type);
  const propTypeConfig = roomTypeStyle(proposedRoom.type);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-ink/65 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={() => !isSaving && onCancel()}
    >
      <div
        className="bg-surface rounded-modal border border-hairline shadow-lg max-w-lg w-full p-4 sm:p-4 flex flex-col gap-2 text-ink font-sans my-auto relative z-10"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-hairline pb-2">
          <div className="flex items-center gap-2">
            <Lucide.CalendarClock size={20} className="flex-none text-ink-secondary" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-body font-semibold text-ink ">
                  Confirm reservation adjustment
                </h3>
                <span className="text-label font-semibold px-2 py-0.5 rounded-control bg-subtle text-ink">
                  {type === 'move-room' ? 'Room Transfer' : type === 'move-date' ? 'Date Reschedule' : 'Room & Date Change'}
                </span>
              </div>
              <p className="text-label text-ink-secondary mt-0.5">
                Review proposed alterations for <strong className="text-ink">{reservation.guestName}</strong> ({reservation.id})
              </p>
            </div>
          </div>

          <IconButton variant="ghost"
            type="button"
            aria-label="Close dialog"
            onClick={onCancel}
            disabled={isSaving}
            className="transition-colors cursor-pointer"
          >
            <Lucide.X size={16} />
          </IconButton>
        </div>

        {/* Before & After Comparison Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          
          {/* Current Booking State */}
          <div className="pms-panel pms-panel-sunken flex flex-col gap-2 text-label">
            <div className="flex items-center justify-between text-ink-secondary font-semibold text-label ">
              <span>Original allocation</span>
              <Lucide.History size={16} />
            </div>

            <div>
              <span className="text-label text-ink-secondary">Assigned room</span>
              <div className="flex items-center gap-2 mt-0.5">
                <RoomTag>{originalRoom.number}</RoomTag>
                <span className={`text-label font-semibold px-2 py-0.2 rounded border ${origTypeConfig.badgeBg}`}>
                  {originalRoom.type}
                </span>
              </div>
            </div>

            <div className="h-[1px] bg-border/70" />

            <div>
              <span className="text-label text-ink-secondary">Stay duration</span>
              <p className="font-semibold text-ink mt-0.5">
                {showRange(originalCheckIn, originalCheckOut)}
              </p>
              <span className="text-label text-ink-secondary">({originalNights} {originalNights === 1 ? 'night' : 'nights'})</span>
            </div>

            <div className="h-[1px] bg-border/70" />

            <div>
              <span className="text-label text-ink-secondary">Room charges</span>
              <p className="text-body font-semibold font-mono text-ink mt-0.5">
                ₹{originalTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* Proposed Booking State */}
          <div className="p-3 rounded-card border-2 border-primary/80 bg-primary/10 flex flex-col gap-2 text-label shadow-xs relative">
            <div className="flex items-center justify-between text-[var(--color-primary)] font-semibold text-label ">
              <span>Proposed allocation</span>
              <Lucide.Sparkles size={16} />
            </div>

            <div>
              <span className="text-label text-ink-secondary">New room</span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-body font-semibold ${isRoomChanged ? 'text-[var(--color-primary)]' : 'text-ink'}`}>
                  Room {proposedRoom.number}
                </span>
                <span className={`text-label font-semibold px-2 py-0.2 rounded border ${propTypeConfig.badgeBg}`}>
                  {proposedRoom.type}
                </span>
              </div>
            </div>

            <div className="h-[1px] bg-primary/10" />

            <div>
              <span className="text-label text-ink-secondary">New stay dates</span>
              <p className={`font-semibold mt-0.5 ${isDatesChanged ? 'text-[var(--color-primary)]' : 'text-ink'}`}>
                {showRange(proposedCheckIn, proposedCheckOut)}
              </p>
              <span className="text-label text-ink-secondary font-medium">
                ({proposedNights} {proposedNights === 1 ? 'night' : 'nights'})
              </span>
            </div>

            <div className="h-[1px] bg-primary/10" />

            <div>
              <div className="flex items-center justify-between">
                <span className="text-label text-ink-secondary">New room charges</span>
                {priceDifference !== 0 && (
                  <span
                    className={`text-label font-semibold px-2 py-0.2 rounded ${
                      priceDifference > 0
                        ? 'bg-warning-bg text-warning-text'
                        : 'bg-success-bg text-success-text'
                    }`}
                  >
                    {priceDifference > 0 ? `+₹${priceDifference.toLocaleString('en-IN')}` : `-₹${Math.abs(priceDifference).toLocaleString('en-IN')}`}
                  </span>
                )}
              </div>
              <p className="text-body font-semibold font-mono text-ink mt-0.5">
                ₹{proposedTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>

        </div>

        {/* Pricing Delta Summary Pill */}
        <div className="pms-panel pms-panel-sunken flex items-center justify-between text-label">
          <div className="flex items-center gap-2">
            <Lucide.Receipt size={16} className="text-ink-secondary" />
            <span className="text-ink-secondary font-medium">Change in room charges (before tax):</span>
          </div>
          <span className="font-semibold font-mono text-ink">
            {priceDifference === 0
              ? 'No Price Change (₹0.00)'
              : priceDifference > 0
              ? `Additional ₹${priceDifference.toLocaleString('en-IN')}.00 more`
              : `₹${Math.abs(priceDifference).toLocaleString('en-IN')}.00 less`}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
          <Button variant="secondary"
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="transition-colors cursor-pointer"
          >
            Cancel & revert
          </Button>
          
          <Button variant="primary"
            type="button"
            onClick={() => onConfirm()}
            disabled={isSaving}
            className="flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Lucide.Loader2 size={16} className="animate-spin" />
                <span>Saving…</span>
              </>
            ) : (
              <>
                <Lucide.CheckCircle2 size={16} />
                <span>Confirm change</span>
              </>
            )}
          </Button>
        </div>

      </div>
    </div>,
    document.body
  );
}
