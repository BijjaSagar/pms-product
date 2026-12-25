import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import type { NavItem, NavTarget, ViewId } from '../../config/navigation';
import { Card } from '../ui/display';
import { Button } from '../ui/primitives';

/** One message in place of a page: what happened, what to do about it, and the way out. */
function PageMessage({ icon: Icon, title, children, actions }: {
  icon: Lucide.LucideIcon;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="pms-page">
      <Card className="flex flex-col items-center justify-center py-12 text-center">
        <Icon size={24} className="text-ink-secondary" aria-hidden="true" />
        <h1 className="mt-3">{title}</h1>
        <div className="mt-1 max-w-[60ch] text-body text-ink-secondary">{children}</div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>
      </Card>
    </div>
  );
}

/** The person's role does not include this screen. */
export function ForbiddenPage({
  permission,
  userRole,
  propertyName,
  home,
  onGo,
}: {
  permission: string;
  userRole?: string;
  propertyName?: string;
  /** The first screen this user may open, offered as the way out. */
  home: NavItem;
  onGo: (t: NavTarget) => void;
}) {
  return (
    <PageMessage
      icon={Lucide.ShieldAlert}
      title="You cannot open this page"
      actions={<Button variant="primary" onClick={() => onGo({ view: home.id })}>Go to {home.label}</Button>}
    >
      <p>
        Your role at {propertyName || 'this property'}, {userRole || 'staff member'}, does not include it. Ask the
        property admin to add <span className="font-medium text-ink">{permission}</span> if you need it.
      </p>
    </PageMessage>
  );
}

const PLACES: { label: string; view: ViewId; icon: Lucide.LucideIcon }[] = [
  { label: 'Reservations', view: 'reservations', icon: Lucide.CalendarDays },
  { label: 'Room overview', view: 'room-overview', icon: Lucide.BedDouble },
  { label: 'Guest directory', view: 'guests', icon: Lucide.BookUser },
  { label: 'Settings', view: 'settings', icon: Lucide.Settings },
];

/** The address leads nowhere. Only screens this person may open are offered. */
export function NotFoundPage({ home, canOpen, onGo }: {
  home: NavItem;
  canOpen: (view: ViewId) => boolean;
  onGo: (t: NavTarget) => void;
}) {
  return (
    <PageMessage
      icon={Lucide.Compass}
      title="Page not found"
      actions={
        <>
          <Button variant="primary" onClick={() => onGo({ view: home.id })}>Go to {home.label}</Button>
          {PLACES.filter(({ view }) => view !== home.id && canOpen(view)).map(({ label, view, icon: Icon }) => (
            <Button key={view} icon={<Icon size={16} aria-hidden="true" />} onClick={() => onGo({ view })}>{label}</Button>
          ))}
        </>
      }
    >
      <p>This page does not exist, or it has moved. Choose where to go next.</p>
    </PageMessage>
  );
}
