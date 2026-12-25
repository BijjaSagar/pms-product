import type { LucideIcon } from 'lucide-react';
import { OpsEmpty } from '../../../../shared/components/ui/ops';

export function ComingSoonPanel({ title, description, icon }: { title: string; description: string; icon: LucideIcon }) {
  return <OpsEmpty icon={icon} title={`${title} is not available yet`} hint={description.replace(/\.$/, '')} />;
}
