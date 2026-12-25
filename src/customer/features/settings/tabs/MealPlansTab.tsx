import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { useAuth } from '../../../../shared/features/auth/AuthContext';
import { mealPlanApi, type MealPlanDetails } from '../../../../shared/services/mealPlanApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button, TextField } from '../../../../shared/components/ui/primitives';
import { Card, TableContainer } from '../../../../shared/components/ui/display';
import { TableStateRows } from '../../../../shared/components/feedback/Skeleton';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';

type NameField = 'displayName' | 'shortDisplayName';

const MAX_LENGTH: Record<NameField, number> = { displayName: 60, shortDisplayName: 10 };

/** Text that turns into an input when pressed, and saves on Enter or blur. */
function EditableText({
  value,
  label,
  maxLength,
  canEdit,
  onSave,
}: {
  value: string;
  label: string;
  maxLength: number;
  canEdit: boolean;
  onSave: (next: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const finish = (save: boolean) => {
    const next = draft?.trim();
    setDraft(null);
    if (save && next && next !== value) void onSave(next);
  };

  if (draft !== null) {
    return (
      <TextField
        autoFocus
        value={draft}
        maxLength={maxLength}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true);
          if (e.key === 'Escape') finish(false);
        }}
      />
    );
  }

  if (!canEdit) return <span className="block py-0.5">{value}</span>;
  return (
    <Button variant="bare" onClick={() => setDraft(value)} aria-label={`Change ${label.toLowerCase()}: ${value}`} className="flex cursor-pointer items-center gap-2 rounded-control py-0.5 text-left hover:text-primary">
      {value}
      <Lucide.Pencil size={14} className="flex-none text-ink-secondary" aria-hidden="true" />
    </Button>
  );
}

export function MealPlansTab({ propertyId }: { propertyId: string }) {
  // The server keeps one list for every property and lets only the platform owner rename it.
  const canEdit = useAuth().me?.user.role === 'SUPER_ADMIN';
  const load = useCallback(() => mealPlanApi.list(propertyId), [propertyId]);
  const resource = useApiResource(load);
  // Saved renames sit on top of what was loaded, so the table never reloads.
  const [saved, setSaved] = useState<Record<string, MealPlanDetails>>({});

  const rename = async (code: string, field: NameField, value: string) => {
    try {
      const updated = await mealPlanApi.update(propertyId, code, { [field]: value });
      setSaved((prev) => ({ ...prev, [code]: updated }));
    } catch (err) {
      toast('Could not save the name', { detail: displayError(err), tone: 'danger' });
    }
  };

  return (
    <div className="pms-page">
      <PageHeader title="Meal plans" subtitle={canEdit ? 'How each meal plan is named, in every property' : 'How each meal plan is named. The names are shared by every property, so only the platform owner can change them'} />
      <Card>
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell className="w-32">Display order</TableHeaderCell>
              <TableHeaderCell>Constant name</TableHeaderCell>
              <TableHeaderCell>Display name</TableHeaderCell>
              <TableHeaderCell>Short display name</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resource.data ? (
              resource.data.map((loaded) => {
                const plan = saved[loaded.code] ?? loaded;
                return (
                  <TableRow key={plan.code} className="border-b border-hairline last:border-b-0">
                    <TableCell className="text-ink-secondary">{plan.displayOrder}</TableCell>
                    <TableCell className="text-ink-secondary">{plan.code}</TableCell>
                    <TableCell className="font-medium text-ink">
                      <EditableText
                        value={plan.displayName}
                        label={`Display name of ${plan.code}`}
                        maxLength={MAX_LENGTH.displayName}
                        canEdit={canEdit}
                        onSave={(next) => rename(plan.code, 'displayName', next)}
                      />
                    </TableCell>
                    <TableCell className="font-medium text-ink">
                      <EditableText
                        value={plan.shortDisplayName}
                        label={`Short display name of ${plan.code}`}
                        maxLength={MAX_LENGTH.shortDisplayName}
                        canEdit={canEdit}
                        onSave={(next) => rename(plan.code, 'shortDisplayName', next)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableStateRows cols={4} loading={resource.loading} error={resource.error} empty="No records yet" />
            )}
          </TableBody>
        </Table>
      </TableContainer>
      </Card>
    </div>
  );
}
