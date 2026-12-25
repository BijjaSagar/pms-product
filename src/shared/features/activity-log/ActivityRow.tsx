import { Button } from '../../components/ui/primitives';
import type { ActivityEntry } from '../../services/activityApi';
import { TONE_CLASSES } from '../../theme/tone';
import { KIND_STYLES, activityKind, clockTime, dayName, fullStamp, roleName, subjectText } from './activityMeta';

/** One entry of the log: what happened, who did it and when. `withDay` adds the day where no day heading stands above. */
export function ActivityRow({ entry, showPerson, showProperty, withDay = false, onOpen }: { entry: ActivityEntry; showPerson: boolean; showProperty: boolean; withDay?: boolean; onOpen: () => void }) {
  const kind = KIND_STYLES[activityKind(entry)];
  const place = showProperty ? (entry.property?.name ?? entry.owner?.name) : undefined;
  const about = [...(showPerson ? [entry.actor.name, roleName(entry.actor.role)] : []), ...(place ? [place] : [])];
  return (
    <li>
      <Button variant="bare"
        onClick={onOpen}
        className="flex w-full cursor-pointer items-center gap-2 px-(--card-pad) py-1 text-left transition-colors hover:bg-subtle focus-visible:bg-subtle"
      >
        <span title={kind.label} className={`flex h-6 w-6 flex-none items-center justify-center rounded-full ${TONE_CLASSES[kind.tone].bg} ${TONE_CLASSES[kind.tone].text}`}>
          <kind.Icon size={14} aria-hidden="true" />
        </span>
        <span className="pms-pair flex-1">
          <span className="truncate text-body text-ink">
            <span className={`font-medium ${entry.result === 'failure' ? 'text-danger-text' : ''}`}>{entry.summary}</span>
            {entry.subject ? <span className="text-ink-secondary"> · {subjectText(entry.subject)}</span> : null}
          </span>
          {about.length > 0 ? <span className="truncate text-label text-ink-secondary">{about.join(' · ')}</span> : null}
        </span>
        <time dateTime={entry.createdAt} title={fullStamp(entry.createdAt)} className="tnum flex-none text-label text-ink-secondary">
          {withDay ? `${dayName(entry.createdAt)}, ` : ''}{clockTime(entry.createdAt)}
        </time>
      </Button>
    </li>
  );
}
