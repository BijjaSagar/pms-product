import { useCallback, useEffect, useState } from 'react';
import * as Lucide from 'lucide-react';
import { EYEBROW, HEADING } from '../../../shared/components/brand/brandStyles';
import { PropertyStatusBadge } from '../../../shared/components/ui/PropertyStatusBadge';
import { Button } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { AuthLayout } from '../../../shared/features/auth/AuthLayout';
import { activationApi } from '../../../shared/services/approvalApi';
import { displayError } from '../../../shared/services/errors';
import { propertyDirectoryApi } from '../../../shared/services/platformApi';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';

/** How often the screen asks whether the property has been approved. */
const CHECK_EVERY_MS = 30_000;

/**
 * Shown to an owner instead of their console while every property they have submitted is still waiting for the platform
 * (or was sent back). Nothing else is reachable until at least one property is approved. It checks on its own, and the
 * owner is told here the moment the property is approved.
 */
export function PropertyReviewPage() {
  const { reload, logout } = useAuth();
  const properties = useApiResource(() => propertyDirectoryApi.list(), []);
  const [checking, setChecking] = useState(false);
  const [resubmitting, setResubmitting] = useState<string | null>(null);
  const { refresh } = properties;

  const check = useCallback(
    async (manual: boolean) => {
      setChecking(true);
      try {
        const session = await reload();
        refresh();
        const approved = session?.user.propertyMemberships.some((m) => m.property.status === 'PENDING_ACTIVATION' || m.property.status === 'ACTIVE');
        if (approved) toast('Your property was approved', { detail: 'Enter its activation key on Properties to start using it.', tone: 'success' });
        else if (manual) toast('Still under review', { detail: 'We will tell you here as soon as it is approved.', tone: 'info' });
      } catch (cause: unknown) {
        if (manual) toast(cause instanceof Error ? cause.message : 'Could not check the review.', { tone: 'danger' });
      } finally {
        setChecking(false);
      }
    },
    [reload, refresh],
  );

  useEffect(() => {
    const timer = window.setInterval(() => void check(false), CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [check]);

  const resubmit = async (id: string, name: string) => {
    setResubmitting(id);
    try {
      await activationApi.resubmit(id);
      toast('Sent for review again', { detail: `${name} is back with Hotel PMX.`, tone: 'success' });
      refresh();
    } catch (cause) {
      toast('Could not submit the property', { detail: displayError(cause), tone: 'danger' });
    } finally {
      setResubmitting(null);
    }
  };

  const list = properties.data ?? [];
  const sentBack = list.some((p) => p.status === 'REJECTED');

  return (
    <AuthLayout sectionLabel="Property under review">
      <header>
        <Lucide.Hourglass size={20} className="flex-none text-ink-secondary" aria-hidden="true" />
        <p className={`${EYEBROW} mt-5`}>{sentBack ? 'Needs changes' : 'Under review'}</p>
        <h1 className={`mt-3 text-[28px] font-semibold leading-tight text-ink sm:text-[32px] ${HEADING}`}>
          {sentBack ? 'Your property was sent back.' : 'Your property is submitted for review.'}
        </h1>
        <p className="mt-3 text-[15px] text-ink-secondary" role="status">
          {sentBack
            ? 'Read the note below, then submit the property again.'
            : 'You will be notified here as soon as it is approved. You cannot open your dashboard until then.'}
        </p>
      </header>

      {list.length > 0 ? (
        <ul className="mt-6 flex flex-col gap-2" aria-label="Your properties">
          {list.map((property) => (
            <li key={property.id} className="rounded-xl border border-border bg-white/80 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-ink">{property.name}</p>
                  <p className="truncate text-[12px] text-ink-secondary">{[property.city, property.country].filter(Boolean).join(', ')}</p>
                </div>
                <PropertyStatusBadge status={property.status} />
              </div>
              {property.status === 'REJECTED' ? (
                <div className="mt-2 flex flex-col gap-2">
                  {property.rejectionReason ? <p className="rounded-lg border border-danger-border bg-danger-bg p-3 text-[13px] text-danger-text">{property.rejectionReason}</p> : null}
                  <Button variant="primary" disabled={resubmitting === property.id} onClick={() => void resubmit(property.id, property.name)} icon={<Lucide.Send size={16} />}>
                    {resubmitting === property.id ? 'Submitting…' : 'Submit again'}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={checking} onClick={() => void check(true)} icon={<Lucide.RefreshCw size={16} className={checking ? 'animate-spin' : ''} />}>
          Check status
        </Button>
        <Button variant="ghost" onClick={() => void logout()} icon={<Lucide.LogOut size={16} />}>
          Sign out
        </Button>
      </div>
    </AuthLayout>
  );
}
