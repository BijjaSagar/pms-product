import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button, IconButton } from '../../../../shared/components/ui/primitives';
import { TableContainer, CardTitle } from '../../../../shared/components/ui/display';
import { requireActivePropertyId } from '../../../../shared/services/propertyAccess';
import {
  rateManagementApi,
  type RatePackage,
  type RatePackageInput,
} from '../../../../shared/services/rateManagementApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { toast } from '../../../../shared/utils/toast';
import { PackageFormDialog } from './PackageFormDialog';
import type { RateHistoryEvent } from './types';
import { Pagination } from '../../../../shared/components/ui/controls';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { EmptyNote } from '../../../../shared/components/ui/ops';

interface Props {
  onOpenActivityLogs: () => void;
  onLogActivity: (title: string, detail: string, tone?: RateHistoryEvent['tone']) => void;
}

const PAGE_SIZE = 10;

export function PackagesPanel({ onOpenActivityLogs, onLogActivity }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RatePackage | null>(null);
  const [page, setPage] = useState(0);

  const loadPackages = useCallback(() => rateManagementApi.listPackages(requireActivePropertyId()), []);
  const packagesResource = useApiResource(loadPackages);
  const packages = packagesResource.data ?? [];

  const totalPages = Math.max(1, Math.ceil(packages.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = packages.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (pkg: RatePackage) => {
    setEditing(pkg);
    setDialogOpen(true);
  };

  const handleSubmit = async (input: RatePackageInput) => {
    const propertyId = requireActivePropertyId();
    if (editing) {
      await rateManagementApi.updatePackage(propertyId, editing.id, input);
      onLogActivity('Package updated', input.name, 'success');
      toast(`${input.name} updated`, { tone: 'success' });
    } else {
      await rateManagementApi.createPackage(propertyId, input);
      onLogActivity('Package created', input.name, 'success');
      toast(`${input.name} created`, { tone: 'success' });
    }
    setDialogOpen(false);
    setEditing(null);
    packagesResource.refresh();
  };

  const handleDelete = async (pkg: RatePackage) => {
    try {
      await rateManagementApi.deletePackage(requireActivePropertyId(), pkg.id);
      onLogActivity('Package deleted', pkg.name, 'warning');
      toast(`${pkg.name} deleted`, { tone: 'info' });
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : 'Could not delete the package.', { tone: 'danger' });
    }
    packagesResource.refresh();
  };

  return (
    <>
      <CardTitle
        title="Packages"
        action={<>
          <Button variant="secondary" type="button" onClick={() => toast('Select or create a package to configure mapping', { tone: 'info' })}>Packages mapping</Button>
          <Button variant="secondary" type="button" onClick={onOpenActivityLogs}>Activity logs</Button>
          <Button variant="primary" type="button" onClick={openAdd} icon={<Lucide.Plus size={16} />}>Add package</Button>
        </>}
      />

      {packagesResource.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load packages: {packagesResource.error}</p>
      ) : (
        <TableContainer>
          <Table className="min-w-[600px]">
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="w-[80px]">Colour</TableHeaderCell>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Package type</TableHeaderCell>
                <TableHeaderCell className="text-right">Action</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {packagesResource.data === null ? (
                <TableRow>
                  <TableCell colSpan={4}><EmptyNote>Loading packages…</EmptyNote></TableCell>
                </TableRow>
              ) : visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}><EmptyNote>No packages yet. Add one to start</EmptyNote></TableCell>
                </TableRow>
              ) : (
                visible.map((pkg) => (
                  <TableRow key={pkg.id}>
                    <TableCell>
                      <span
                        role="img"
                        aria-label={`Colour ${pkg.color}`}
                        className="block h-4 w-4 rounded-full"
                        style={{ background: pkg.color }}
                      />
                    </TableCell>
                    <TableCell className="font-medium text-ink">{pkg.name}</TableCell>
                    <TableCell className="text-ink-secondary">{pkg.packageType}</TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center gap-1">
                      <IconButton
                        variant="ghost"
                        type="button"
                        onClick={() => openEdit(pkg)}
                        aria-label={`Edit ${pkg.name}`}
                        title="Edit package"
                      >
                        <Lucide.Pencil size={16} />
                      </IconButton>
                      <IconButton
                        variant="ghost"
                        type="button"
                        onClick={() => { void handleDelete(pkg); }}
                        aria-label={`Delete ${pkg.name}`}
                        title="Delete package"
                        className="text-danger-text hover:text-danger-text"
                      >
                        <Lucide.Trash2 size={16} />
                      </IconButton>
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {totalPages > 1 ? (
        <div className="mt-2">
          <Pagination page={safePage} totalPages={totalPages} onChange={setPage} summary={`Page ${safePage + 1} of ${totalPages}`} />
        </div>
      ) : null}

      {dialogOpen && (
        <PackageFormDialog
          initial={editing}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          onSubmit={handleSubmit}
        />
      )}
    </>
  );
}
