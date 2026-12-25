import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { taxSetupApi, type TaxSetupRuleInput, type TaxSetupRuleRow } from '../../../../shared/services/taxSetupApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button } from '../../../../shared/components/ui/primitives';
import { ConfirmDialog } from '../../../../shared/components/ui/overlays';
import { PanelLoadState } from '../../../../shared/components/feedback/Skeleton';
import { Card, TableActionBtn, TableContainer } from '../../../../shared/components/ui/display';
import { ReadOnlyNotice } from '../components/SettingsKit';
import { TaxRuleForm } from '../components/TaxRuleForm';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { showDate } from '../../../../shared/utils/date';
import { EmptyNote } from '../../../../shared/components/ui/ops';

/** "2026-10-14" -> "14 Oct 2026"; a rule with no end date has nothing to show. */
const formatDay = (iso: string) =>
  showDate(iso);

export function TaxRuleTab({ canManage }: { canManage: boolean }) {
  const load = useCallback(async () => {
    const [rules, categories] = await Promise.all([taxSetupApi.rules(), taxSetupApi.categories()]);
    return { rules, categories };
  }, []);
  const resource = useApiResource(load);
  // `undefined` is closed, `null` is adding, a row is editing it.
  const [editing, setEditing] = useState<TaxSetupRuleRow | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<TaxSetupRuleRow | null>(null);

  const rules = resource.data?.rules ?? [];
  const categories = resource.data?.categories ?? [];

  const save = async (body: TaxSetupRuleInput) => {
    try {
      if (editing) await taxSetupApi.updateRule(editing.id, body);
      else await taxSetupApi.createRule(body);
      resource.refresh();
      toast(editing ? 'Tax rule updated' : 'Tax rule added', { detail: body.name, tone: 'success' });
      setEditing(undefined);
    } catch (err) {
      toast('Could not save tax rule', { detail: displayError(err), tone: 'danger' });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await taxSetupApi.deleteRule(deleting.id);
      resource.refresh();
      toast('Tax rule deleted', { detail: deleting.name, tone: 'success' });
    } catch (err) {
      toast('Could not delete tax rule', { detail: displayError(err), tone: 'danger' });
    }
  };

  return (
    <div className="pms-page">
      <PageHeader
        title="Tax rule"
        subtitle="Which tax applies to a category, and the slabs it is charged in"
        action={
          canManage ? (
            <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setEditing(null)}>
              Add rule
            </Button>
          ) : null
        }
      />
      {!canManage ? <ReadOnlyNotice what="tax rules" /> : null}

      {!resource.data ? (
        <PanelLoadState error={resource.error} label="Loading tax rules" />
      ) : (
        <Card>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Name</TableHeaderCell>
                  <TableHeaderCell>Description</TableHeaderCell>
                  <TableHeaderCell>Start date</TableHeaderCell>
                  <TableHeaderCell>End date</TableHeaderCell>
                  {canManage ? <TableHeaderCell className="w-28 text-right">Actions</TableHeaderCell> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell className="font-medium text-ink">{rule.name}</TableCell>
                    <TableCell className="break-words text-ink-secondary">{rule.description || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink">{formatDay(rule.startDate)}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink">{formatDay(rule.endDate)}</TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <TableActionBtn icon={Lucide.Pencil} title={`Edit ${rule.name}`} onClick={() => setEditing(rule)} />
                          <TableActionBtn icon={Lucide.Trash2} variant="danger" title={`Delete ${rule.name}`} onClick={() => setDeleting(rule)} />
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {rules.length === 0 ? (
            <EmptyNote>{canManage ? 'No tax rules yet. Use Add rule to create the first one' : 'No tax rules yet'}</EmptyNote>
          ) : null}
        </Card>
      )}

      {editing !== undefined ? (
        <TaxRuleForm key={editing?.id ?? 'new'} rule={editing} categories={categories} onSave={save} onClose={() => setEditing(undefined)} />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        title="Delete tax rule"
        body={`Delete "${deleting?.name ?? ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
