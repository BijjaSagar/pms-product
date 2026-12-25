import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { BODY, EYEBROW, HEADING } from '../../../components/brand/brandStyles';
import { Button } from '../../../components/ui/primitives';
import { displayError } from '../../../services/errors';
import { ownerApi } from '../../../services/ownerApi';
import { toast } from '../../../utils/toast';
import { CategoriesStep } from './CategoriesStep';
import { FloorsStep } from './FloorsStep';
import { PropertyStep } from './PropertyStep';
import { PropertyFolio } from './PropertyFolio';
import { SetupStepBar } from './SetupStepBar';
import {
  SETUP_STEPS,
  autoFillFloors,
  categoryIssues,
  emptyProperty,
  floorsProblem,
  newCategory,
  propertyErrors,
  pruneFloors,
  roomsOnFloors,
} from './draft';
import type { CategoryDraft, FloorRooms, PropertyDraft } from './draft';
import { pathOf, useAddress, useKeptScroll } from '../../../../shared/navigation/address';

const STEP_HINTS = [
  'Tell us the basics about the property.',
  'List the room types it offers. Room numbers come next.',
  'Add rooms to each floor and choose a category for every room. When you submit, Hotel PMX reviews the whole property.',
];

/** Each step has its own address after the wizard's, so Back goes to the step before. The first one is the wizard's own. */
const STEP_PATHS = ['', 'categories', 'floors'];

interface SetupWizardProps {
  /** The owner company the new property belongs to. */
  ownerId: string;
  /** The top-right "Exit setup" action. */
  exitAction?: ReactNode;
  /** Called once the property, its categories and its rooms are saved and sent for approval. */
  onDone: (propertyId: string) => void;
}

/**
 * Adds one property to an owner company: details, room categories, then floors and rooms. Submitting sends it to the
 * Super Super Admin for review; it is switched on later with the activation key issued when it is approved.
 */
export function SetupWizard({ ownerId, exitAction, onDone }: SetupWizardProps) {
  const { parts, open, leave } = useAddress();
  const [reached, setReached] = useState(0);
  // After a reload the answers are gone, so an address further on starts at the first step again.
  const step = Math.min(reached, Math.max(0, STEP_PATHS.indexOf(parts[2] ?? '')));
  const stepPath = (index: number) => pathOf(...parts.slice(0, 2), ...STEP_PATHS.slice(index, index + 1).filter(Boolean));
  const scroller = useRef<HTMLDivElement>(null);
  useKeptScroll(scroller);
  const [property, setProperty] = useState<PropertyDraft>(emptyProperty);
  const [categories, setCategories] = useState<CategoryDraft[]>(() => [newCategory()]);
  const [floors, setFloors] = useState<FloorRooms>({});
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const errors = propertyErrors(property);
  const categoryCheck = categoryIssues(categories);
  const placed = roomsOnFloors(floors, property.floors).filter((r) => r.categoryId).length;

  const goTo = (next: number) => {
    open(stepPath(next));
    setReached((r) => Math.max(r, next));
    setTried(false);
  };

  const toCategories = () => {
    setTried(true);
    if (Object.keys(errors).length > 0) {
      toast('A few details are missing', { detail: 'Please complete the highlighted fields.', tone: 'warning' });
      return;
    }
    goTo(1);
  };

  const toFloors = () => {
    setTried(true);
    if (!categoryCheck.valid) {
      toast('Room categories need attention', { detail: 'Give every category a unique name.', tone: 'warning' });
      return;
    }
    // Keep what was drawn, but drop floors that no longer exist and unlink removed categories.
    const pruned = pruneFloors(floors, property.floors, categories);
    const hasRooms = roomsOnFloors(pruned, property.floors).length > 0;
    setFloors(hasRooms ? pruned : autoFillFloors(property.floors, property.rooms, categories));
    goTo(2);
  };

  /** True when the floors hold exactly the property's rooms; otherwise says what is wrong. */
  const floorsComplete = () => {
    const problem = floorsProblem(floors, property.floors, property.rooms);
    if (!problem) return true;
    setFailure(problem);
    toast('The floors are not complete', { detail: problem, tone: 'warning' });
    return false;
  };

  const submit = async () => {
    setTried(true);
    if (!floorsComplete()) return;
    setFailure(null);
    setSaving(true);
    try {
      // One request that saves everything or nothing, so a failed try leaves nothing to resume.
      const nameOf = new Map(categories.map((c) => [c.id, c.name.trim()]));
      const created = await ownerApi.addProperty(ownerId, {
        property: {
          name: property.name.trim(),
          abbreviation: property.code,
          city: property.city.trim(),
          ...(property.state.trim() ? { state: property.state.trim() } : {}),
          country: property.country,
          defaultCurrency: property.currency,
          numberOfFloors: property.floors,
          totalRooms: property.rooms,
        },
        categories: categories.map((c) => ({ name: c.name.trim() })),
        floors: Array.from({ length: property.floors }, (_, i) => i + 1)
          .map((floor) => ({ floor, rooms: (floors[floor] ?? []).map((r) => ({ category: nameOf.get(r.categoryId) ?? '' })) }))
          .filter((f) => f.rooms.length > 0),
      });
      toast('Sent for approval', { detail: `${property.name.trim()} is with Hotel PMX for review. You will enter its activation key once it is approved.`, tone: 'success' });
      onDone(created.propertyId);
    } catch (cause) {
      const detail = displayError(cause);
      setFailure(detail);
      toast('Could not submit the property', { detail, tone: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`flex h-dvh flex-col bg-page text-ink ${BODY}`}>
      <header className="flex h-16 flex-none items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex items-center gap-2">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-control bg-primary text-primary-foreground">
              <Lucide.Hotel size={16} aria-hidden="true" />
            </span>
            <span className={`text-title font-semibold text-ink ${HEADING}`}>Hotel PMX</span>
          </span>
          <span aria-hidden="true" className="h-5 w-px bg-border max-xs:hidden" />
          <span className="truncate text-body text-ink-secondary max-xs:hidden">Add a property</span>
        </div>
        <div className="flex-none">{exitAction}</div>
      </header>

      <SetupStepBar steps={SETUP_STEPS} step={step} reached={reached} onJump={(next) => !saving && goTo(next)} />

      <div className="flex min-h-0 flex-1">
        <PropertyFolio
          steps={SETUP_STEPS}
          property={property}
          categories={categories}
          placed={placed}
          completed={step}
          status={step >= 2 ? 'ready' : 'draft'}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Only this area scrolls; the header, step bar, folio and footer stay put. */}
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4">
            <div className="w-full">
              <p className={EYEBROW}>
                Step {step + 1} of {SETUP_STEPS.length}
              </p>
              <h1 className={`mt-1 text-disp3 font-semibold text-ink ${HEADING}`}>{SETUP_STEPS[step]}</h1>
              <p className="mb-2 mt-1 text-body text-ink-secondary">{STEP_HINTS[step]}</p>

              {step === 0 && (
                <PropertyStep value={property} onChange={(patch) => setProperty((p) => ({ ...p, ...patch }))} errors={tried ? errors : {}} />
              )}
              {step === 1 && <CategoriesStep categories={categories} onChange={setCategories} showErrors={tried} />}
              {step === 2 && (
                <FloorsStep floorCount={property.floors} floors={floors} categories={categories} totalRooms={property.rooms} onChange={setFloors} />
              )}

              {failure && (
                <div role="alert" className="pms-notice pms-notice-danger mt-2 flex items-start gap-2 font-medium">
                  <Lucide.AlertCircle size={16} className="mt-px flex-none" aria-hidden="true" />
                  <span>{failure}</span>
                </div>
              )}
            </div>
          </div>

          <footer className="flex flex-none items-center justify-between gap-2 border-t border-border bg-surface px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-4">
            <Button variant="ghost" disabled={step === 0 || saving} onClick={() => leave(stepPath(step - 1))} icon={<Lucide.ArrowLeft size={16} />}>
              Back
            </Button>
            {step === 0 && (
              <Button variant="primary" className="max-sm:flex-1" onClick={toCategories}>
                Continue <Lucide.ArrowRight size={16} />
              </Button>
            )}
            {step === 1 && (
              <Button variant="primary" className="max-sm:flex-1" onClick={toFloors}>
                Continue <Lucide.ArrowRight size={16} />
              </Button>
            )}
            {step === 2 && (
              <Button variant="primary" className="max-sm:flex-1" onClick={() => void submit()} disabled={saving}>
                {saving ? (
                  <>
                    <Lucide.Loader2 size={16} className="animate-spin" /> Submitting…
                  </>
                ) : (
                  <>
                    Submit for approval <Lucide.Send size={16} />
                  </>
                )}
              </Button>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
