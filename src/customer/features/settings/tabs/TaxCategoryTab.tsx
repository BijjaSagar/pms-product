import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { taxSetupApi, type TaxCategoryRow } from '../../../../shared/services/taxSetupApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { displayError } from '../../../../shared/services/errors';
import { toast } from '../../../../shared/utils/toast';
import { Button, TextArea, TextField } from '../../../../shared/components/ui/primitives';
import { Field } from '../../../../shared/components/ui/controls';
import { ConfirmDialog, Modal } from '../../../../shared/components/ui/overlays';
import { PanelLoadState } from '../../../../shared/components/feedback/Skeleton';
import { Card, TableActionBtn, TableContainer } from '../../../../shared/components/ui/display';
import { ReadOnlyNotice } from '../components/SettingsKit';
import { PageHeader } from '../../../../shared/components/layout/PageHeader';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { EmptyNote } from '../../../../shared/components/ui/ops';

/** Add or edit one category; the form is remounted for each category, so it always starts from its values. */
function CategoryForm({
  category,
  taken,
  onSave,
  onClose,
}: {
  category: TaxCategoryRow | null;
  /** Names already in use by other categories. */
  taken: string[];
  onSave: (name: string, description: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const duplicate = taken.some((t) => t.toLowerCase() === trimmed.toLowerCase());

  const submit = async () => {
    if (!trimmed || duplicate) return;
    setSaving(true);
    try {
      await onSave(trimmed, description.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? 'Edit tax category' : 'Add tax category'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saving || !trimmed || duplicate} onClick={() => void submit()}>
            {category ? 'Save changes' : 'Add category'}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Name"
          required
          error={duplicate ? 'A category with this name already exists.' : undefined}
        >
          <TextField autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Room Tariff" />
        </Field>
        <Field label="Description">
          <TextArea
            rows={3}
            value={description}
            maxLength={200}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What this category is used for"
          />
        </Field>
      </form>
    </Modal>
  );
}

export function TaxCategoryTab({ canManage }: { canManage: boolean }) {
  const load = useCallback(() => taxSetupApi.categories(), []);
  const resource = useApiResource(load);
  // `undefined` is closed, `null` is adding, a row is editing it.
  const [editing, setEditing] = useState<TaxCategoryRow | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<TaxCategoryRow | null>(null);

  const rows = resource.data ?? [];

  const save = async (name: string, description: string) => {
    try {
      if (editing) await taxSetupApi.updateCategory(editing.id, { name, description });
      else await taxSetupApi.createCategory({ name, description });
      resource.refresh();
      toast(editing ? 'Tax category updated' : 'Tax category added', { detail: name, tone: 'success' });
      setEditing(undefined);
    } catch (err) {
      toast('Could not save tax category', { detail: displayError(err), tone: 'danger' });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await taxSetupApi.deleteCategory(deleting.id);
      resource.refresh();
      toast('Tax category deleted', { detail: deleting.name, tone: 'success' });
    } catch (err) {
      toast('Could not delete tax category', { detail: displayError(err), tone: 'danger' });
    }
  };

  return (
    <div className="pms-page">
      <PageHeader
        title="Tax category"
        subtitle="Group charges so the right tax can be applied to them"
        action={
          canManage ? (
            <Button variant="primary" icon={<Lucide.Plus size={16} />} onClick={() => setEditing(null)}>
              Add category
            </Button>
          ) : null
        }
      />
      {!canManage ? <ReadOnlyNotice what="tax categories" /> : null}

      {!resource.data ? (
        <PanelLoadState error={resource.error} label="Loading tax categories" />
      ) : (
        <Card>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Name</TableHeaderCell>
                  <TableHeaderCell>Description</TableHeaderCell>
                  {canManage ? <TableHeaderCell className="w-28 text-right">Actions</TableHeaderCell> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium text-ink">{row.name}</TableCell>
                    <TableCell className="break-words text-ink-secondary">{row.description || '—'}</TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <TableActionBtn icon={Lucide.Pencil} title={`Edit ${row.name}`} onClick={() => setEditing(row)} />
                          <TableActionBtn icon={Lucide.Trash2} variant="danger" title={`Delete ${row.name}`} onClick={() => setDeleting(row)} />
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {rows.length === 0 ? (
            <EmptyNote>{canManage ? 'No tax categories yet. Use Add category to create the first one' : 'No tax categories yet'}</EmptyNote>
          ) : null}
        </Card>
      )}

      {editing !== undefined ? (
        <CategoryForm
          key={editing?.id ?? 'new'}
          category={editing}
          taken={rows.filter((r) => r.id !== editing?.id).map((r) => r.name)}
          onSave={save}
          onClose={() => setEditing(undefined)}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        title="Delete tax category"
        body={`Delete "${deleting?.name ?? ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
