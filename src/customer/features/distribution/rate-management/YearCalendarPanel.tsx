import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as Lucide from 'lucide-react';
import { PageTabs } from '../../../../shared/components/ui/PageTabs';
import { Button, IconButton } from '../../../../shared/components/ui/primitives';
import { requireActivePropertyId } from '../../../../shared/services/propertyAccess';
import {
  rateManagementApi,
  type PlannerMode,
} from '../../../../shared/services/rateManagementApi';
import { useApiResource } from '../../../../shared/services/useApiResource';
import { toast } from '../../../../shared/utils/toast';
import { BUSINESS_DATE } from './data';
import type { RateHistoryEvent, RatePlan } from './types';

interface Props {
  plans: RatePlan[];
  onLogActivity: (title: string, detail: string, tone?: RateHistoryEvent['tone']) => void;
}

interface PaletteItem {
  id: string;
  name: string;
  color: string;
  isDefault?: boolean;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The days of one month, with leading blanks so weeks start on Monday. */
function monthCells(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const blanks = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length }, (_, index) => new Date(Date.UTC(year, month, index + 1)).toISOString().slice(0, 10)),
  ];
}

export function YearCalendarPanel({ plans, onLogActivity }: Props) {
  const [mode, setMode] = useState<PlannerMode>('bar');
  const [year, setYear] = useState(() => Number(BUSINESS_DATE.slice(0, 4)));
  const [legendOpen, setLegendOpen] = useState(false);
  const [selectedBrushId, setSelectedBrushId] = useState<string>('');
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pickerState, setPickerState] = useState<{ iso: string; x: number; y: number } | null>(null);
  const paintingRef = useRef(false);
  const legendRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const loadPackages = useCallback(() => rateManagementApi.listPackages(requireActivePropertyId()), []);
  const packagesResource = useApiResource(loadPackages);

  const paletteItems: PaletteItem[] = useMemo(() => {
    if (mode === 'bar') {
      return plans
        .filter((plan) => plan.status === 'Active')
        .map((plan) => ({ id: plan.id, name: plan.name, color: plan.color, isDefault: plan.isDefault }));
    }
    return (packagesResource.data ?? []).map((pkg) => ({
      id: pkg.id,
      name: pkg.name,
      color: pkg.color,
    }));
  }, [mode, plans, packagesResource.data]);

  const itemById = useMemo(
    () => new Map(paletteItems.map((item) => [item.id, item])),
    [paletteItems],
  );

  const activeBrushId = useMemo(() => {
    if (selectedBrushId && itemById.has(selectedBrushId)) return selectedBrushId;
    return paletteItems[0]?.id ?? '';
  }, [selectedBrushId, itemById, paletteItems]);

  const activeBrush = itemById.get(activeBrushId) ?? null;

  const availableIds = useMemo(() => paletteItems.map((item) => item.id), [paletteItems]);
  const defaultId = useMemo(() => paletteItems.find((item) => item.isDefault)?.id ?? paletteItems[0]?.id, [paletteItems]);
  const idsSignature = availableIds.join(',');

  const loadPlanner = useCallback(
    () => rateManagementApi.getPlannerAssignments(requireActivePropertyId(), year, mode, availableIds, defaultId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, mode, idsSignature, defaultId],
  );
  const plannerResource = useApiResource(loadPlanner, [year, mode, idsSignature, defaultId]);

  const savedAssignments = useMemo(() => plannerResource.data?.assignments ?? {}, [plannerResource.data]);
  const occupancyPct = plannerResource.data?.occupancyPct ?? {};

  const effectiveAssignments = useMemo(
    () => ({ ...savedAssignments, ...draftOverrides }),
    [savedAssignments, draftOverrides],
  );

  const changedCount = useMemo(() => {
    let count = 0;
    for (const [iso, id] of Object.entries(draftOverrides)) {
      if (savedAssignments[iso] !== id) count += 1;
    }
    return count;
  }, [draftOverrides, savedAssignments]);

  useEffect(() => {
    const stopPainting = () => { paintingRef.current = false; };
    window.addEventListener('pointerup', stopPainting);
    return () => window.removeEventListener('pointerup', stopPainting);
  }, []);

  useEffect(() => {
    if (!legendOpen) return;
    const onDown = (event: MouseEvent) => {
      if (legendRef.current && !legendRef.current.contains(event.target as Node)) {
        setLegendOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [legendOpen]);

  useEffect(() => {
    if (!pickerState) return;
    const onDown = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerState(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickerState(null);
    };
    const onScroll = () => setPickerState(null);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [pickerState]);

  const assignDay = (iso: string, itemId: string) => {
    if (!itemId) return;
    setDraftOverrides((previous) => ({ ...previous, [iso]: itemId }));
  };

  const handleModeChange = (nextMode: PlannerMode) => {
    setMode(nextMode);
    setDraftOverrides({});
    setPickerState(null);
    setSelectedBrushId('');
  };

  const handleYearChange = (nextYear: number) => {
    setYear(nextYear);
    setDraftOverrides({});
    setPickerState(null);
  };

  const handleReset = () => {
    setDraftOverrides({});
    setPickerState(null);
  };

  const handleApply = async () => {
    if (changedCount === 0) return;
    setSaving(true);
    try {
      await rateManagementApi.savePlannerAssignments(requireActivePropertyId(), year, mode, effectiveAssignments);
      setDraftOverrides({});
      setPickerState(null);
      plannerResource.refresh();
      const label = mode === 'bar' ? 'BAR Rates' : 'Packages';
      onLogActivity('Rate planner updated', `${label} · ${year} (${changedCount} ${changedCount === 1 ? 'day' : 'days'})`, 'success');
      toast(`Applied ${changedCount} ${changedCount === 1 ? 'day' : 'days'} in ${year} Rate Planner`, { tone: 'success' });
    } catch (cause: unknown) {
      toast(cause instanceof Error ? cause.message : 'Could not save the rate planner.', { tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="year-calendar-title">
      <PageTabs
        label="Rate planner mode"
        idPrefix="rate-planner"
        panelId="rate-planner-panel"
        active={mode}
        onChange={handleModeChange}
        tabs={[
          { id: 'bar', label: 'BAR Rates' },
          { id: 'packages', label: 'Packages' },
        ]}
      />

      <div id="rate-planner-panel" role="tabpanel" aria-labelledby={`rate-planner-tab-${mode}`} className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div ref={legendRef} className="relative">
              <Button
                variant="secondary"
                type="button"
                aria-expanded={legendOpen}
                onClick={() => setLegendOpen((open) => !open)}
              >
                Legend <Lucide.ChevronDown size={14} />
              </Button>
              {legendOpen && (
                <div className="absolute left-0 top-full z-30 mt-1.5 min-w-[220px] rounded-card border border-border bg-surface p-2 shadow-lg">
                  <p className="px-2 py-1 text-caption font-semibold text-ink-muted">
                    {mode === 'bar' ? 'Best Available Rates' : 'Packages'}
                  </p>
                  {paletteItems.length === 0 ? (
                    <p className="px-2 py-2 text-label text-ink-muted">
                      {mode === 'bar' ? 'No active rate plans.' : 'No packages created yet.'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-0.5">
                      {paletteItems.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => { setSelectedBrushId(item.id); setLegendOpen(false); }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-label transition-colors ${
                              activeBrushId === item.id ? 'bg-muted-surface font-semibold text-ink' : 'text-ink-secondary hover:bg-muted-surface'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-sm border border-border" style={{ background: item.color }} />
                              <span>{item.name}</span>
                            </span>
                            {item.isDefault && <span className="text-caption text-ink-muted">Default</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {paletteItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select rate to apply on click or drag">
                {paletteItems.map((item) => {
                  const selected = item.id === activeBrushId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedBrushId(item.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-semibold transition-colors ${
                        selected
                          ? 'border-[var(--color-primary)] bg-muted-surface text-ink shadow-xs'
                          : 'border-border bg-surface text-ink-secondary hover:bg-muted-surface'
                      }`}
                    >
                      <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: item.color }} />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <IconButton variant="ghost" type="button" onClick={() => handleYearChange(year - 1)} aria-label="Previous year">
                <Lucide.ChevronLeft size={16} />
              </IconButton>
              <h2 id="year-calendar-title" className="tnum min-w-[56px] text-center text-body font-bold text-ink" aria-live="polite">{year}</h2>
              <IconButton variant="ghost" type="button" onClick={() => handleYearChange(year + 1)} aria-label="Next year">
                <Lucide.ChevronRight size={16} />
              </IconButton>
            </div>

            <Button variant="primary" type="button" disabled={changedCount === 0 || saving} onClick={() => { void handleApply(); }}>
              {saving ? 'Applying…' : changedCount > 0 ? `Apply (${changedCount})` : 'Apply'}
            </Button>
            <Button variant="danger" type="button" disabled={changedCount === 0 || saving} onClick={handleReset}>
              <Lucide.RotateCcw size={14} /> Reset
            </Button>
          </div>
        </div>

        <p className="text-caption text-ink-muted">
          {activeBrush
            ? `Click or drag across calendar days to apply "${activeBrush.name}". Right-click any day to pick a different rate.`
            : mode === 'packages'
              ? 'Create a package in the Package tab to assign it on the Rate Planner.'
              : 'Activate a rate plan in Best Available Rates to assign it on the Rate Planner.'}
        </p>

        {plannerResource.error ? (
          <p role="alert" className="text-label text-danger-text">Could not load rate planner: {plannerResource.error}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 12 }, (_, month) => {
              const name = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }).toUpperCase();
              return (
                <div key={month} className="overflow-hidden rounded-card border border-border bg-surface shadow-xs">
                  <div className="border-b border-border bg-muted-surface py-1.5 text-center">
                    <h3 className="text-label font-bold tracking-wide text-ink">{name}</h3>
                  </div>

                  <div className="p-2">
                    <div className="mb-1 grid grid-cols-7 text-center">
                      {WEEKDAYS.map((day, idx) => (
                        <span key={`${day}-${idx}`} className="py-1 text-caption font-bold text-ink-secondary">{day}</span>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-px bg-border p-px">
                      {monthCells(year, month).map((iso, index) => {
                        if (!iso) return <div key={`blank-${index}`} className="h-[44px] bg-muted-surface" />;
                        const assignedId = effectiveAssignments[iso];
                        const assignedItem = assignedId ? itemById.get(assignedId) : undefined;
                        const isDirty = draftOverrides[iso] !== undefined && draftOverrides[iso] !== savedAssignments[iso];
                        const occ = occupancyPct[iso];
                        const dayNum = Number(iso.slice(8));
                        const cellBg = assignedItem
                          ? `linear-gradient(to bottom right, transparent calc(50% - 0.5px), color-mix(in srgb, var(--color-ink) 22%, transparent) 50%, transparent calc(50% + 0.5px)), color-mix(in srgb, ${assignedItem.color} 46%, var(--color-surface))`
                          : undefined;

                        return (
                          <button
                            key={iso}
                            type="button"
                            aria-label={`${iso}${assignedItem ? ` · ${assignedItem.name}` : ' · Unassigned'}`}
                            title={`${iso} · ${assignedItem ? assignedItem.name : 'Unassigned'}${occ !== undefined ? ` · ${occ}%` : ''}`}
                            onPointerDown={(event) => {
                              if (event.button !== 0 || !activeBrushId) return;
                              paintingRef.current = true;
                              setPickerState(null);
                              assignDay(iso, activeBrushId);
                            }}
                            onPointerEnter={() => {
                              if (paintingRef.current && activeBrushId) assignDay(iso, activeBrushId);
                            }}
                            onContextMenu={(event) => {
                              if (paletteItems.length === 0) return;
                              event.preventDefault();
                              const menuWidth = 190;
                              const menuHeight = paletteItems.length * 34 + 44;
                              const x = Math.min(event.clientX, window.innerWidth - menuWidth - 12);
                              const y = Math.min(event.clientY, window.innerHeight - menuHeight - 12);
                              setPickerState({ iso, x: Math.max(12, x), y: Math.max(12, y) });
                            }}
                            style={cellBg ? { background: cellBg } : undefined}
                            className={`tnum relative flex h-[44px] w-full cursor-pointer select-none flex-col items-center justify-center bg-surface text-label font-medium text-ink transition-opacity hover:opacity-90 ${
                              iso === BUSINESS_DATE ? 'ring-2 ring-inset ring-[var(--color-primary)]' : ''
                            }`}
                          >
                            {isDirty && (
                              <span
                                aria-hidden="true"
                                className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-ink"
                              />
                            )}
                            <span>{dayNum}</span>
                            {occ !== undefined && assignedItem && (
                              <span className="absolute bottom-0.5 left-1 text-[9px] leading-none text-ink-secondary">
                                {occ}%
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {pickerState && createPortal(
        <div
          ref={pickerRef}
          role="menu"
          aria-label={`Select rate for ${pickerState.iso}`}
          style={{ left: pickerState.x, top: pickerState.y }}
          className="fixed z-50 min-w-[190px] rounded-card border border-border bg-surface p-2 shadow-xl"
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-border px-2 pb-1.5">
            <span className="tnum text-caption font-semibold text-ink">{pickerState.iso}</span>
            <button
              type="button"
              onClick={() => setPickerState(null)}
              className="cursor-pointer bg-transparent p-0 text-ink-muted hover:text-ink"
              aria-label="Close rate picker"
            >
              <Lucide.X size={13} />
            </button>
          </div>
          <div className="flex flex-col gap-0.5">
            {paletteItems.map((item) => {
              const currentId = effectiveAssignments[pickerState.iso];
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => { assignDay(pickerState.iso, item.id); setPickerState(null); }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-label transition-colors ${
                    currentId === item.id ? 'bg-muted-surface font-semibold text-ink' : 'text-ink-secondary hover:bg-muted-surface'
                  }`}
                >
                  <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full border border-border" style={{ background: item.color }} />
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
