import { useCallback, useState } from 'react';
import * as Lucide from 'lucide-react';
import { Button, IconButton } from '../../../../shared/components/ui/primitives';
import { TableContainer } from '../../../../shared/components/ui/display';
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
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="packages-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="packages-title" className="text-title font-semibold text-ink">Packages</h2>
          <button
            type="button"
            onClick={() => toast('Select or create a package to configure mapping', { tone: 'info' })}
            className="inline-flex w-fit cursor-pointer items-center gap-2 bg-transparent p-0 text-label font-medium text-ink-secondary hover:text-ink"
          >
            <Lucide.CalendarDays size={16} className="shrink-0" />
            <span>Packages mapping</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" type="button" onClick={openAdd}>
            <Lucide.PlusCircle size={16} /> Add
          </Button>
          <Button variant="secondary" type="button" onClick={onOpenActivityLogs}>
            Activity logs
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 text-label">
        <button
          type="button"
          disabled={safePage === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          className="cursor-pointer bg-transparent p-0 font-medium text-[var(--color-primary)] hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
        >
          &lt;&lt; Prev
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages - 1}
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
          className="cursor-pointer bg-transparent p-0 font-medium text-[var(--color-primary)] hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
        >
          Next &gt;&gt;
        </button>
      </div>

      {packagesResource.error ? (
        <p role="alert" className="text-label text-danger-text">Could not load packages: {packagesResource.error}</p>
      ) : (
        <TableContainer>
          <table className="pms-table min-w-[600px]">
            <thead>
              <tr>
                <th className="w-[80px]">Color</th>
                <th>Name</th>
                <th>Packages type</th>
                <th className="w-[90px] text-center">Edit</th>
                <th className="w-[90px] text-center">Delete</th>
              </tr>
            </thead>
            <tbody>
              {packagesResource.data === null ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-label text-ink-secondary">Loading packages…</td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-label text-ink-secondary">
                    No packages yet. Click Add to create one.
                  </td>
                </tr>
              ) : (
                visible.map((pkg) => (
                  <tr key={pkg.id}>
                    <td>
                      <span
                        role="img"
                        aria-label={`Colour ${pkg.color}`}
                        className="block h-4 w-4 rounded-full"
                        style={{ background: pkg.color }}
                      />
                    </td>
                    <td className="font-medium text-ink">{pkg.name}</td>
                    <td className="text-ink-secondary">{pkg.packageType}</td>
                    <td className="text-center">
                      <IconButton
                        variant="ghost"
                        type="button"
                        onClick={() => openEdit(pkg)}
                        aria-label={`Edit ${pkg.name}`}
                        title="Edit package"
                      >
                        <Lucide.Pencil size={16} />
                      </IconButton>
                    </td>
                    <td className="text-center">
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
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableContainer>
      )}

      {dialogOpen && (
        <PackageFormDialog
          initial={editing}
          onClose={() => { setDialogOpen(false); setEditing(null); }}
          onSubmit={handleSubmit}
        />
      )}
    </section>
  );
}
