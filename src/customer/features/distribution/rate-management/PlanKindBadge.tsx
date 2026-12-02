import { Badge } from '../../../../shared/components/ui/display';
import type { RatePlanKind } from '../../../../shared/services/rateApi';
import { PLAN_KIND_LABEL } from './data';

const TONE: Record<RatePlanKind, 'info' | 'success' | 'neutral'> = { BAR: 'info', PACKAGE: 'success', DERIVED: 'neutral' };

/** What kind of plan this is: the base price, a package, or one that follows another plan. */
export function PlanKindBadge({ kind }: { kind: RatePlanKind }) {
  return <Badge tone={TONE[kind]}>{PLAN_KIND_LABEL[kind]}</Badge>;
}
