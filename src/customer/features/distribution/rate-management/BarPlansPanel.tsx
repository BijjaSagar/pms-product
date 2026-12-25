import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button } from '../../../../shared/components/ui/primitives';
import { Badge, TableContainer } from '../../../../shared/components/ui/display';
import { PageTabs } from '../../../../shared/components/ui/PageTabs';
import type { RatePlan } from './types';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { EmptyNote } from '../../../../shared/components/ui/ops';

interface Props {
  plans: RatePlan[];
  connectedChannelIds: string[];
  onEdit: (plan: RatePlan) => void;
  onToggleStatus: (plan: RatePlan) => void;
}

type PlanTab = 'active' | 'inactive';

function MappingStatus({ plan, connectedChannelIds }: { plan: RatePlan; connectedChannelIds: string[] }) {
  if (plan.isDefault) return <Badge tone="info" dot>Default</Badge>;
  const mapped = plan.channels.filter((id) => connectedChannelIds.includes(id)).length;
  const total = plan.channels.length;
  if (!mapped) return <Badge tone="neutral" dot>Unmapped</Badge>;
  if (mapped < total) return <Badge tone="warning" dot>Partially mapped · {mapped}/{total}</Badge>;
  return <Badge tone="success" dot>Mapped · {mapped} channels</Badge>;
}

export function BarPlansPanel({ plans, connectedChannelIds, onEdit, onToggleStatus }: Props) {
  const [tab, setTab] = useState<PlanTab>('active');
  // Scheduled plans are not selling yet, so they are listed with the inactive ones.
  const active = plans.filter((plan) => plan.status === 'Active');
  const inactive = plans.filter((plan) => plan.status !== 'Active');
  const visible = tab === 'active' ? active : inactive;

  return (
    <>
      <PageTabs
        label="Plan status"
        idPrefix="bar-plans"
        panelId="bar-plans-panel"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'active', label: 'Active plans', badge: active.length },
          { id: 'inactive', label: 'Inactive plans', badge: inactive.length },
        ]}
      />
      <div id="bar-plans-panel" role="tabpanel" aria-labelledby={`bar-plans-tab-${tab}`} className="min-w-0">
        <TableContainer>
          <Table className="min-w-[620px]">
            <TableHeader>
              <TableRow><TableHeaderCell className="w-[80px]">Colour</TableHeaderCell><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Mapping status</TableHeaderCell><TableHeaderCell className="text-right">Action</TableHeaderCell></TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((plan) => (
                <TableRow key={plan.id}>
                  <TableCell><span role="img" aria-label={`Colour ${plan.color}`} className="block h-4 w-4 rounded-full" style={{ background: plan.color }} /></TableCell>
                  <TableCell className="font-medium text-ink">{plan.name}</TableCell>
                  <TableCell><MappingStatus plan={plan} connectedChannelIds={connectedChannelIds} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" type="button" onClick={() => onEdit(plan)} aria-label={`Edit ${plan.name}`}>
                        <Lucide.Pencil size={16} /> Edit
                      </Button>
                      <Button variant="secondary" type="button" onClick={() => onToggleStatus(plan)} className="whitespace-nowrap">
                        {plan.status === 'Active' ? <Lucide.Pause size={16} /> : <Lucide.Play size={16} />}
                        {plan.status === 'Active' ? 'Mark as inactive' : 'Mark as active'}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {visible.length === 0 && (
                <TableRow><TableCell colSpan={4}><EmptyNote>{`No ${tab} plans`}</EmptyNote></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </div>
    </>
  );
}
