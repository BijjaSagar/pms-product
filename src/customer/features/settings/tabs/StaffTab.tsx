import { StaffPanel } from '../../../../shared/features/staff/StaffPanel';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';

/** Who works at this property and their department roles. The server decides who may change them. */
export function StaffTab({ propertyId }: { propertyId: string }) {
  return (
    <div className="pms-page">
      <PageHeader title="Team & roles" subtitle="Each person has one department role. Switching someone off signs them out at once" />
      <StaffPanel propertyId={propertyId} />
    </div>
  );
}
