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
    <div className="flex min-h-[75vh] items-center justify-center p-4 sm:p-8 pms-animate-fade-in">
      <div
        className="relative w-full max-w-[560px] overflow-hidden rounded-3xl border p-6 sm:p-8 shadow-2xl backdrop-blur-md text-center bg-surface border-border"
        style={{ boxShadow: 'var(--shadow-xl), 0 0 0 1px var(--color-border)' }}
      >
        {/* Ambient background glow */}
        <div
          className="absolute -top-24 -left-24 h-48 w-48 rounded-full blur-3xl pointer-events-none opacity-20 bg-warning-text"
        />
        <div
          className="absolute -bottom-24 -right-24 h-48 w-48 rounded-full blur-3xl pointer-events-none opacity-20 bg-primary"
        />

        {/* Central Icon Badge */}
        <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl shadow-md border bg-warning-bg border-warning-border text-warning-text"
        >
          <Lucide.ShieldAlert size={40} strokeWidth={1.8} />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-warning-text text-warning-foreground shadow-sm">
            <Lucide.Lock size={13} strokeWidth={2.4} />
          </span>
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-label font-bold tracking-wide uppercase mb-3 bg-warning-bg text-warning-text"
          style={{ border: '1px solid var(--color-warning-border)' }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-warning-text animate-pulse" />
          <span>Security & Governance · 403 Forbidden</span>
        </div>

        {/* Title & Body */}
        <h1 className="text-disp2 sm:text-disp3 font-bold tracking-tight text-ink">
          Access Restricted to This View
        </h1>

        <p className="mt-2 text-body leading-relaxed text-ink-secondary max-w-[440px] mx-auto">
          Your staff role at <strong className="text-ink">{propertyName || 'this property'}</strong> does not include the required permission{' '}
          <code className="rounded px-1.5 py-0.5 font-mono text-label bg-muted text-ink font-semibold border border-border">
            {permission}
          </code>.
        </p>

        {/* User Identity Chip */}
        <div
          className="my-5 flex items-center justify-center gap-2 rounded-xl border p-2.5 max-w-[360px] mx-auto text-label border-border bg-muted-surface"
        >
          <Lucide.UserCheck size={14} className="text-ink-muted" />
          <span className="text-ink-secondary">Current Role:</span>
          <span className="font-bold text-ink">{userRole || 'Staff Member'}</span>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Button variant="primary"
            type="button"
            onClick={() => onGo({ view: home.id })}
            className="w-full sm:w-auto flex items-center justify-center gap-2"
          >
            <Lucide.LayoutDashboard size={15} />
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
            Request Access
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
    <div className="flex min-h-[75vh] items-center justify-center p-4 sm:p-8 pms-animate-fade-in">
      <div
        className="relative w-full max-w-[560px] overflow-hidden rounded-3xl border p-6 sm:p-8 shadow-2xl backdrop-blur-md text-center bg-surface border-border"
        style={{ boxShadow: 'var(--shadow-xl), 0 0 0 1px var(--color-border)' }}
      >
        {/* Central Icon Badge */}
        <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl shadow-md border text-primary"
          style={{ background: 'color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))', borderColor: 'color-mix(in srgb, var(--color-primary) 30%, transparent)' }}
        >
          <Lucide.Compass size={40} strokeWidth={1.8} />
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow-sm">
            <Lucide.HelpCircle size={13} strokeWidth={2.4} />
          </span>
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-label font-bold tracking-wide uppercase mb-3 text-primary"
          style={{ background: 'color-mix(in srgb, var(--color-primary) 14%, transparent)', border: '1px solid color-mix(in srgb, var(--color-primary) 25%, transparent)' }}
        >
          <span>Navigation Service · 404 Screen Not Found</span>
        </div>

        <h1 className="text-disp2 sm:text-disp3 font-bold tracking-tight text-ink">
          Page or View Unavailable
        </h1>

        <p className="mt-2 text-body leading-relaxed text-ink-secondary max-w-[440px] mx-auto">
          The view or route you requested could not be resolved in this hotel PMS session. It may have moved or been decommissioned.
        </p>

        {/* Quick Nav Suggestions */}
        <div className="my-6 grid grid-cols-2 gap-2 text-left">
          {[
            { label: 'Front Desk Bookings', view: 'reservations' as const, icon: Lucide.CalendarDays },
            { label: 'Live Room Overview', view: 'room-overview' as const, icon: Lucide.BedDouble },
            { label: 'Guest Directory', view: 'guests' as const, icon: Lucide.BookUser },
            { label: 'System Settings', view: 'settings' as const, icon: Lucide.Settings },
          ].map((item) => (
            <Button variant="secondary"
              key={item.label}
              type="button"
              onClick={() => onGo({ view: item.view })}
              className="flex items-center gap-2 transition-colors border-border bg-surface"
            >
              <item.icon size={15} className="text-primary flex-none" />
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
          <Lucide.Home size={15} />
          <span>Back to Dashboard</span>
        </Button>
      </div>
    </div>
  );
}
