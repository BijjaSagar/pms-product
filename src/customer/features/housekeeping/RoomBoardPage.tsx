import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Lucide from 'lucide-react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Drawer } from '../../../shared/components/ui/overlays';
import { Button, TextArea } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { displayError } from '../../../shared/services/errors';
import { housekeepingStatusApi, type HousekeepingStatusDetails } from '../../../shared/services/housekeepingStatusApi';
import { roomStatusApi, type RoomStatusRow } from '../../../shared/services/roomStatusApi';
import { isServerProperty } from '../../../shared/services/serverProperty';
import { useApiResource } from '../../../shared/services/useApiResource';
import { toast } from '../../../shared/utils/toast';

/** How often the board asks again, so a change made on another phone shows up. */
const REFRESH_MS = 30_000;

interface Board {
  statuses: HousekeepingStatusDetails[];
  rooms: RoomStatusRow[];
}

/** The room board: every room by floor with its housekeeping status, and a tap to change it. */
export function RoomBoard() {
  const { me, can } = useAuth();
  const propertyId = me?.activePropertyId ?? '';
  const onServer = propertyId !== '' && isServerProperty(propertyId);
  const canMark = can('housekeeping.complete');
  const canInspect = can('housekeeping.inspect');
  const [note, setNote] = useState('');

  const load = useCallback(async (): Promise<Board> => {
    if (!onServer) return { statuses: [], rooms: [] };
    const [statuses, rooms] = await Promise.all([housekeepingStatusApi.list(propertyId), roomStatusApi.list(propertyId)]);
    return { statuses, rooms };
  }, [onServer, propertyId]);
  const resource = useApiResource(load, [propertyId]);
  const { refresh } = resource;

  useEffect(() => {
    if (!onServer) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [onServer, refresh]);

  const [filter, setFilter] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const board = resource.data;
  const statusById = useMemo(() => new Map((board?.statuses ?? []).map((s) => [s.id, s])), [board]);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    board?.rooms.forEach((room) => result.set(room.statusId, (result.get(room.statusId) ?? 0) + 1));
    return result;
  }, [board]);
  const floors = useMemo(() => {
    const byFloor = new Map<number, RoomStatusRow[]>();
    (board?.rooms ?? [])
      .filter((room) => filter === null || room.statusId === filter)
      .forEach((room) => byFloor.set(room.floor, [...(byFloor.get(room.floor) ?? []), room]));
    return [...byFloor.entries()].sort(([a], [b]) => a - b);
  }, [board, filter]);
  const open = board?.rooms.find((room) => room.roomId === openId) ?? null;

  if (!onServer) {
    return (
      <div className="flex min-h-52 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
        <Lucide.SprayCan size={22} className="text-ink-muted" aria-hidden="true" />
        <p className="text-body font-semibold text-ink">The room board is not available for this property</p>
        <p className="text-label text-ink-secondary">Housekeeping is kept on the server, and this is a demonstration property.</p>
      </div>
    );
  }
  if (resource.initialLoading) return <PageSkeleton />;

  async function choose(room: RoomStatusRow, status: HousekeepingStatusDetails) {
    setSaving(true);
    try {
      await roomStatusApi.set(propertyId, room.roomId, status.id);
      toast.success(`Room ${room.roomNumber} is now ${status.name}`);
      setOpenId(null);
      refresh();
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setSaving(false);
    }
  }

  async function inspect(room: RoomStatusRow, result: 'PASS' | 'FAIL') {
    setSaving(true);
    try {
      await roomStatusApi.inspect(propertyId, room.roomId, result, note.trim() || undefined);
      toast.success(result === 'PASS' ? `Room ${room.roomNumber} passed` : `Room ${room.roomNumber} sent back for cleaning`);
      setNote('');
      setOpenId(null);
      refresh();
    } catch (cause) {
      toast.error(displayError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 pms-animate-fade-in pb-8">
      {resource.error ? (
        <div className="flex items-center gap-2 rounded-xl bg-danger-bg p-4 text-body text-danger-text" role="alert">
          <Lucide.AlertCircle size={18} aria-hidden="true" />
          <span>Could not load the room board: {resource.error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        <button
          type="button"
          onClick={() => setFilter(null)}
          aria-pressed={filter === null}
          className={`min-h-11 cursor-pointer rounded-full border px-4 text-label font-semibold ${filter === null ? 'border-primary bg-soft text-ink' : 'border-border bg-surface text-ink-secondary'}`}
        >
          All rooms <span className="tnum ml-1">{board?.rooms.length ?? 0}</span>
        </button>
        {(board?.statuses ?? []).map((status) => (
          <button
            key={status.id}
            type="button"
            onClick={() => setFilter(filter === status.id ? null : status.id)}
            aria-pressed={filter === status.id}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-label font-semibold ${filter === status.id ? 'border-primary bg-soft text-ink' : 'border-border bg-surface text-ink-secondary'}`}
          >
            <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: status.color }} />
            {status.name} <span className="tnum">{counts.get(status.id) ?? 0}</span>
          </button>
        ))}
      </div>

      {floors.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center" role="status">
          <Lucide.SearchX size={22} className="text-ink-muted" aria-hidden="true" />
          <p className="text-body font-semibold text-ink">{board?.rooms.length ? 'No rooms in this status' : 'No rooms yet'}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-6">
        {floors.map(([floor, rooms]) => (
          <section key={floor} aria-label={`Floor ${floor}`}>
            <h2 className="mb-3 text-title font-bold leading-tight text-ink">Floor {floor}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
              {rooms.map((room) => {
                const status = statusById.get(room.statusId);
                return (
                  <button
                    key={room.roomId}
                    type="button"
                    onClick={() => {
                      setNote('');
                      setOpenId(room.roomId);
                    }}
                    aria-label={`Room ${room.roomNumber}, ${status?.name ?? 'no status'}${room.occupied ? ', occupied' : ''}`}
                    className="flex min-h-[4.5rem] min-w-0 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-xl border border-border border-l-[6px] bg-surface px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                    style={{ borderLeftColor: status?.color }}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="tnum text-title font-bold text-ink">{room.roomNumber}</span>
                      {room.occupied ? <Lucide.BedDouble size={16} aria-hidden="true" className="text-ink-secondary" /> : null}
                    </span>
                    <span className="w-full truncate text-label font-semibold text-ink">{status?.name ?? 'Unknown'}</span>
                    <span className="w-full truncate text-micro text-ink-secondary">{room.category}{room.occupied ? ' · Occupied' : ''}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <Drawer
        open={open !== null}
        onClose={() => setOpenId(null)}
        title={open ? `Room ${open.roomNumber}` : ''}
        subtitle={open ? `${open.category} · Floor ${open.floor}${open.occupied ? ' · Occupied' : ''}` : undefined}
        footer={<Button variant="secondary" onClick={() => setOpenId(null)}>Close</Button>}
      >
        {open ? (
          <div className="flex flex-col gap-2">
            <p className="text-label text-ink-secondary">
              {open.updatedBy ? `Last changed by ${open.updatedBy}.` : 'Nobody has marked this room yet.'}
              {canMark ? ' Choose its new status.' : ' You can see the status but not change it.'}
            </p>
            {open.statusKind === 'TO_BE_INSPECTED' && canInspect ? (
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-soft p-3">
                <p className="text-label font-semibold text-ink">Waiting for inspection</p>
                <TextArea rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="What needs another look (shown on the re-clean job)" aria-label="Inspection note" />
                <div className="flex flex-wrap gap-2">
                  <Button className="min-h-12 min-w-28 flex-1" disabled={saving} onClick={() => void inspect(open, 'PASS')}>
                    <Lucide.Check size={16} aria-hidden="true" /> Pass
                  </Button>
                  <Button variant="secondary" className="min-h-12 min-w-28 flex-1" disabled={saving} onClick={() => void inspect(open, 'FAIL')}>
                    Send back
                  </Button>
                </div>
              </div>
            ) : null}
            {(board?.statuses ?? []).map((status) => {
              const current = status.id === open.statusId;
              return (
                <button
                  key={status.id}
                  type="button"
                  disabled={!canMark || current || saving}
                  onClick={() => void choose(open, status)}
                  aria-current={current ? 'true' : undefined}
                  className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border px-4 text-left text-body font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-60 ${current ? 'border-primary bg-soft' : 'border-border bg-surface'}`}
                >
                  <span aria-hidden="true" className="h-4 w-4 flex-none rounded-full" style={{ backgroundColor: status.color }} />
                  <span className="min-w-0 flex-1 truncate">{status.name}</span>
                  {current ? <Lucide.Check size={18} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
