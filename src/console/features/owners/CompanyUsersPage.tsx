import { useAuth } from '../../../shared/features/auth/AuthContext';
import { OwnerUsersPanel } from './OwnerUsersPanel';

/** An owner's own colleagues: everyone who can sign in for the company. */
export function CompanyUsersPage() {
  const { me } = useAuth();
  const ownerId = me?.user.ownerId;
  return ownerId ? <OwnerUsersPanel ownerId={ownerId} title="Users" /> : null;
}
