import { useState } from 'react';
import { CardSkeleton } from '../../components/feedback/Skeleton';
import { Card, CardTitle } from '../../components/ui/display';
import { EmptyNote } from '../../components/ui/ops';
import { Button } from '../../components/ui/primitives';
import { activityApi, type ActivityEntry } from '../../services/activityApi';
import { useApiResource } from '../../services/useApiResource';
import { ActivityDetailDrawer } from './ActivityDetailDrawer';
import { ActivityRow } from './ActivityRow';

const SHOWN = 12;

/** The newest entries of the activity log, for a dashboard. The server sends each role its own part. */
export function LatestActivity({ onAll }: { onAll: () => void }) {
  const latest = useApiResource(() => activityApi.list({ page: 1, pageSize: SHOWN }), []);
  const [opened, setOpened] = useState<ActivityEntry | null>(null);
  const entries = latest.data?.data ?? [];
  return (
    <Card className="pms-fill">
      <CardTitle title="Latest activity" action={<Button variant="secondary" onClick={onAll}>View all</Button>} />
      {latest.error && !latest.data ? (
        <EmptyNote tone="danger">The activity could not be loaded</EmptyNote>
      ) : !latest.data ? (
        <CardSkeleton lines={5} label="Loading the latest activity" />
      ) : entries.length === 0 ? (
        <EmptyNote>Nothing has happened yet</EmptyNote>
      ) : (
        <ul className="-mx-(--card-pad) -my-1">
          {entries.map((entry) => (
            <ActivityRow key={entry.id} entry={entry} showPerson showProperty={false} withDay onOpen={() => setOpened(entry)} />
          ))}
        </ul>
      )}
      <ActivityDetailDrawer entry={opened} onClose={() => setOpened(null)} />
    </Card>
  );
}
