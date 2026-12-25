import { useCallback, useState } from 'react';
import { mealPlanApi, type MealPlanDetails } from '../../../../shared/services/mealPlanApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { TextField } from '../../../../shared/components/ui/primitives';
import { Card, TableContainer } from '../../../../shared/components/ui/display';
import { TableStateRows } from '../../../../shared/components/feedback/Skeleton';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';

type NameField = 'displayName' | 'shortDisplayName';

const MAX_LENGTH: Record<NameField, number> = { displayName: 60, shortDisplayName: 10 };

/** Text that turns into an input on double-click (or Enter), and saves on Enter or blur. */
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

  return (
    <span
      role={canEdit ? 'button' : undefined}
      tabIndex={canEdit ? 0 : undefined}
      title={canEdit ? 'Double-click to edit' : undefined}
      onDoubleClick={canEdit ? () => setDraft(value) : undefined}
      onKeyDown={canEdit ? (e) => e.key === 'Enter' && setDraft(value) : undefined}
      className={canEdit ? 'block cursor-text rounded px-1 py-0.5 hover:bg-subtle' : 'block px-1 py-0.5'}
    >
      {value}
    </span>
  );
}

export function MealPlansTab({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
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
      <PageHeader title="Meal plans" subtitle="How each meal plan is named. Double-click a name to change it" />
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
