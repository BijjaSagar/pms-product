import { useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../../shared/components/ui/overlays';
import { dayLogApi, type DayEnquiryRow } from '../../../../shared/services/dayLogApi';
import { toast } from '../../../../shared/utils/toast';
import { formatCalendarDate } from '../room-calendar/calendarData';
import { Button } from '../../../../shared/components/ui/primitives';
import { EmptyNote } from '../../../../shared/components/ui/ops';

/** The day's enquiries as a read-only list, with a remove action per row. */
export function DayEnquiriesModal({
  date,
  onClose,
  onChanged,
}: {
  date: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [enquiries, setEnquiries] = useState<DayEnquiryRow[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const info = formatCalendarDate(date);
  const heading = `${info.weekday}, ${info.dayNum} ${info.month} ${info.year}`;

  useEffect(() => {
    let active = true;
    dayLogApi
      .enquiries(date)
      .then((rows) => {
        if (!active) return;
        setEnquiries(rows);
        setIsLoaded(true);
      })
      .catch(() => toast.error('Could not load enquiries', { detail: heading }));
    return () => {
      active = false;
    };
  }, [date, heading]);

  const removeEnquiry = async (row: DayEnquiryRow) => {
    try {
      await dayLogApi.removeEnquiry(row.id);
      setEnquiries((prev) => prev.filter((e) => e.id !== row.id));
      onChanged();
      toast.success('Enquiry removed', { detail: row.guestName });
    } catch {
      toast.error('Enquiry not removed', { detail: row.guestName });
    }
  };

  return (
    <Modal open onClose={onClose} title={`Enquiries · ${heading}`} subtitle="Guest enquiries received for this date" wide>
      <div className="flex flex-col gap-2">
        <span
          className={`self-start rounded-control px-2 py-0.5 text-label font-semibold ${enquiries.length > 0 ? 'bg-info-bg text-info-text' : 'bg-subtle text-ink-secondary'}`}
        >
          {enquiries.length > 0 ? `${enquiries.length} enquir${enquiries.length === 1 ? 'y' : 'ies'}` : 'No enquiries'}
        </span>

        {enquiries.length > 0 ? (
          <ul className="flex max-h-[50vh] flex-col divide-y divide-border overflow-y-auto rounded-control border border-border">
            {enquiries.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-2 px-2 py-2">
                <div className="min-w-0">
                  <p className="text-label font-medium text-ink">
                    {row.guestName}
                    {row.phone ? <span className="ml-2 font-normal text-ink-secondary">{row.phone}</span> : null}
                  </p>
                  <p className="text-label text-ink-secondary text-pretty">{row.detail}</p>
                </div>
                <Button variant="bare"
                  onClick={() => removeEnquiry(row)}
                  aria-label={`Remove enquiry from ${row.guestName}`}
                  title="Remove enquiry"
                  className="pms-icon-quiet"
                >
                  <Lucide.Trash2 size={16} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          isLoaded && <EmptyNote>No enquiries recorded for this date</EmptyNote>
        )}
      </div>
    </Modal>
  );
}
