import { useAuth } from '../../../shared/features/auth/AuthContext';
import { OwnerUsersPanel } from './OwnerUsersPanel';
import { PageHeader } from '../../../shared/components/layout/PageHeader';

/** An owner's own colleagues: everyone who can sign in for the company. */
export function CompanyUsersPage() {
  const { me } = useAuth();
  const ownerId = me?.user.ownerId;
  return (
    <div className="pms-page">
      <PageHeader title="Users" subtitle="Your colleagues and their access" />
      {ownerId ? <OwnerUsersPanel ownerId={ownerId} /> : null}
    </div>
  );
}
