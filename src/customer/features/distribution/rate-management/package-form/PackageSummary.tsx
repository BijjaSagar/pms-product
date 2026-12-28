import type { ReactNode } from 'react';
import { limitLines, type PackageForm, type PackageRoom } from './packageText';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-hairline pt-2">
      <h4 className="text-label font-semibold text-ink">{title}</h4>
      {children}
    </div>
  );
}

/** The package as it will be saved, in plain words. */
export function PackageSummary({ form, rooms, mealName }: { form: PackageForm; rooms: PackageRoom[]; mealName: (code: string) => string }) {
  const chosen = rooms.filter((room) => form.categorySelections[room.id]);
  const limits = limitLines(form);
  const price = [form.prorata && 'Shared over the nights', form.losLinked && 'Follows the length of stay', form.enablePayAtHotel ? 'Can be paid at the hotel' : 'Paid before arrival'].filter(Boolean);
  const shown = [form.showAtBookingEngine ? 'On the booking website' : 'Not on the booking website', form.overrideInclusions && 'Own inclusions', form.overrideTcs && 'Own terms and conditions'].filter(Boolean);
  const quiet = 'text-label text-ink-secondary';
  return (
    <aside aria-label="Summary" className="pms-panel pms-panel-sunken flex min-w-0 flex-col gap-2 lg:sticky lg:top-0 lg:self-start">
      <p className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="h-4 w-4 flex-none rounded-full" style={{ background: form.color }} />
        <strong className="min-w-0 break-words text-title font-semibold text-ink">{form.name.trim() || 'New package'}</strong>
      </p>
      <Part title="Rooms">
        {chosen.length === 0 ? <p className={quiet}>None chosen yet</p> : (
          <ul className="flex flex-col gap-1">
            {chosen.map((room) => (
              <li key={room.id} className={quiet}>
                <span className="text-ink">{room.name}</span>
                {form.categorySelections[room.id]!.mealPlans.length > 0 ? ` · ${form.categorySelections[room.id]!.mealPlans.map(mealName).join(', ')}` : ''}
              </li>
            ))}
          </ul>
        )}
      </Part>
      <Part title="Limits">
        {limits.length === 0 ? <p className={quiet}>None, it can always be booked</p> : (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-label">
            {limits.map(({ label, text }) => <div key={label} className="contents"><dt className="text-ink-secondary">{label}</dt><dd className="text-right text-ink">{text}</dd></div>)}
          </dl>
        )}
      </Part>
      <Part title="Price and payment"><p className={quiet}>{price.join(' · ')}</p></Part>
      <Part title="Shown to guests"><p className={quiet}>{shown.join(' · ')}</p></Part>
    </aside>
  );
}
