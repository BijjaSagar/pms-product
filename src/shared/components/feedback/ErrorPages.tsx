import * as Lucide from 'lucide-react';
import type { NavItem, NavTarget } from '../../config/navigation';
import { toast } from '../../utils/toast';
import { Button } from '../ui/primitives';

/**
 * Premium 403 Forbidden / Restricted Access Page
 */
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
    <div className="flex min-h-[75vh] items-center justify-center p-3 sm:p-4 pms-animate-fade-in">
      <div
        className="relative w-full max-w-[560px] overflow-hidden rounded-modal border p-4 sm:p-4 text-center bg-surface border-border"
        style={{ boxShadow: 'var(--shadow-xl), 0 0 0 1px var(--color-border)' }}
      >

        {/* Central Icon Badge */}
        <Lucide.ShieldAlert size={20} className="mx-auto mb-2 flex-none text-ink-secondary" aria-hidden="true" />

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-control px-2 py-1 text-label font-semibold mb-2 bg-warning-bg text-warning-text"
          style={{ border: '1px solid var(--color-warning-border)' }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-warning-text" />
          <span>Security & Governance · 403 Forbidden</span>
        </div>

        {/* Title & Body */}
        <h1 className="text-disp2 sm:text-disp3 font-semibold text-ink">
          Access restricted to this view
        </h1>

        <p className="mt-1 text-body leading-relaxed text-ink-secondary max-w-[440px] mx-auto">
          Your staff role at <strong className="text-ink">{propertyName || 'this property'}</strong> does not include the required permission{' '}
          <code className="rounded px-2 py-0.5 font-mono text-label bg-muted text-ink font-medium border border-border">
            {permission}
          </code>.
        </p>

        {/* User Identity Chip */}
        <div
          className="pms-panel pms-panel-sunken my-3 flex items-center justify-center gap-2 max-w-[360px] mx-auto text-label"
        >
          <Lucide.UserCheck size={16} className="text-ink-secondary" />
          <span className="text-ink-secondary">Your role:</span>
          <span className="font-semibold text-ink">{userRole || 'Staff member'}</span>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
          <Button variant="primary"
            type="button"
            onClick={() => onGo({ view: home.id })}
            className="w-full sm:w-auto flex items-center justify-center gap-2"
          >
            <Lucide.LayoutDashboard size={16} />
            <span>Go to {home.label}</span>
          </Button>

          <Button variant="secondary"
            type="button"
            onClick={() => {
              toast('Access request dispatched', {
                detail: `Permission request for "${permission}" sent to the property manager.`,
                tone: 'info',
              });
            }}
            className="w-full sm:w-auto transition-colors border-border bg-surface"
          >
            Request access
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Premium 404 View Not Found Page
 */
export function NotFoundPage({ onGo }: { onGo: (t: NavTarget) => void }) {
  return (
    <div className="flex min-h-[75vh] items-center justify-center p-3 sm:p-4 pms-animate-fade-in">
      <div
        className="relative w-full max-w-[560px] overflow-hidden rounded-modal border p-4 sm:p-4 text-center bg-surface border-border"
        style={{ boxShadow: 'var(--shadow-xl), 0 0 0 1px var(--color-border)' }}
      >
        {/* Central Icon Badge */}
        <div className="relative mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-control text-primary"
          style={{ background: 'color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))', borderColor: 'color-mix(in srgb, var(--color-primary) 30%, transparent)' }}
        >
          <Lucide.Compass size={40} />
                  </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 rounded-control px-2 py-1 text-label font-semibold mb-2 text-primary"
          style={{ background: 'color-mix(in srgb, var(--color-primary) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--color-primary) 25%, transparent)' }}
        >
          <span>Page not found</span>
        </div>

        <h1 className="text-disp2 sm:text-disp3 font-semibold text-ink">
          Page or view unavailable
        </h1>

        <p className="mt-1 text-body leading-relaxed text-ink-secondary max-w-[440px] mx-auto">
          This page does not exist, or it has moved. Choose where to go next.
        </p>

        {/* Quick Nav Suggestions */}
        <div className="my-3 grid grid-cols-2 gap-3 text-left">
          {[
            { label: 'Front desk bookings', view: 'reservations' as const, icon: Lucide.CalendarDays },
            { label: 'Live room overview', view: 'room-overview' as const, icon: Lucide.BedDouble },
            { label: 'Guest directory', view: 'guests' as const, icon: Lucide.BookUser },
            { label: 'System settings', view: 'settings' as const, icon: Lucide.Settings },
          ].map((item) => (
            <Button variant="secondary"
              key={item.label}
              type="button"
              onClick={() => onGo({ view: item.view })}
              className="flex items-center gap-2 transition-colors border-border bg-surface"
            >
              <item.icon size={16} className="text-primary flex-none" />
              <span className="truncate">{item.label}</span>
            </Button>
          ))}
        </div>

        {/* Action Button */}
        <Button variant="primary"
          type="button"
          onClick={() => onGo({ view: 'dashboard' })}
          className="inline-flex items-center gap-2"
        >
          <Lucide.Home size={16} />
          <span>Back to dashboard</span>
        </Button>
      </div>
    </div>
  );
}
