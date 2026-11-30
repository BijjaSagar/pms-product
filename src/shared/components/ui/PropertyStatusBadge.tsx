import { Badge } from './display';
import type { PropertyStatus } from '../../services/ownerApi';
import { PROPERTY_STATUS } from '../../utils/propertyStatus';

/** Where a property is in onboarding, in the words both the platform and the owner see. */
export function PropertyStatusBadge({ status }: { status: PropertyStatus }) {
  return (
    <Badge tone={PROPERTY_STATUS[status].tone} size="sm" dot>
      {PROPERTY_STATUS[status].label}
    </Badge>
  );
}
