import { useState } from 'react';
import { todayIso } from '../../utils/date';
import { SelectField, TextField } from './primitives';

interface Parts { day: string; month: string; year: string }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const OLDEST = 120;

const split = (iso: string): Parts => {
  const [year = '', month = '', day = ''] = iso.slice(0, 10).split('-');
  return { day, month, year };
};

/** The date the parts make, or empty while they make none a guest can be born on. */
function join({ day, month, year }: Parts): string {
  const iso = `${year}-${month}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // A date that does not exist, such as 31 February, is unreadable or rolls over to another day.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return '';
  return iso <= todayIso() && Number(year) >= Number(todayIso().slice(0, 4)) - OLDEST ? iso : '';
}

/**
 * A date of birth: day and year are typed, the month is picked. A calendar opens on this month and turns one month at a
 * time, which is hundreds of clicks away from most birthdays. The page gets an empty value until the date is whole.
 */
export function BirthDateField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [typed, setTyped] = useState(() => split(value));
  const [left, setLeft] = useState(false);
  // What was typed stays as it is ("1" on the way to "15"), unless the page has set another date.
  const parts = join(typed) === value ? typed : split(value);
  const filled = Object.values(parts).filter(Boolean).length;
  const problem = !left || filled === 0 || join(parts) ? null : filled < 3 ? 'Enter the day, month and year' : 'Check the date of birth';

  const change = (patch: Partial<Parts>) => {
    const next = { ...parts, ...patch };
    setTyped(next);
    onChange(join(next));
  };
  const digits = (text: string) => text.replace(/\D/g, '');

  return (
    <div className="flex flex-col gap-1" onBlur={(event) => setLeft(!event.currentTarget.contains(event.relatedTarget))}>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,5fr)_minmax(0,4fr)] gap-2">
        <TextField aria-label="Day of birth" inputMode="numeric" maxLength={2} placeholder="DD" autoComplete="off" value={parts.day} onChange={(event) => change({ day: digits(event.target.value) })} />
        <SelectField aria-label="Month of birth" search={false} value={parts.month} onChange={(event) => change({ month: event.target.value })}>
          <option value="">Month</option>
          {MONTHS.map((month, index) => <option key={month} value={String(index + 1).padStart(2, '0')}>{month}</option>)}
        </SelectField>
        <TextField aria-label="Year of birth" inputMode="numeric" maxLength={4} placeholder="YYYY" autoComplete="off" value={parts.year} onChange={(event) => change({ year: digits(event.target.value) })} />
      </div>
      {problem && <p role="alert" className="text-label text-danger-text">{problem}</p>}
    </div>
  );
}
