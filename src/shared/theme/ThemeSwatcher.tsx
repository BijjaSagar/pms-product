import { PRESET_LIST } from './presets';
import { useTheme } from './useTheme';
import { toast } from '../utils/toast';
import { Drawer } from '../components/ui/overlays';
import { Button } from '../components/ui/primitives';

export function ThemeSwatcher({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { preset = 'crimson', setPreset } = useTheme();
  const activePreset = preset || 'crimson';

  return (
    <Drawer open={open} onClose={onClose} title="Theme colours" subtitle="Your choice is kept in this browser">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Colour preset">
            {PRESET_LIST.map((p) => {
              const checked = activePreset === p.id;
              return (
                <Button variant="bare"
                  key={p.id}
                  role="radio"
                  aria-checked={checked}
                  onClick={() => {
                    setPreset(p.id);
                    toast.success(`Theme updated to ${p.name}`, {
                      detail: p.description,
                    });
                  }}
                  className={`pms-choice flex w-full min-w-0 flex-col items-stretch gap-2 whitespace-normal text-left ${checked ? 'is-on' : ''}`}
                >
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-body font-medium text-ink">
                      {p.name}
                    </span>
                    <span
                      className="flex h-4 w-4 flex-none items-center justify-center rounded-full border text-label font-semibold border-primary"
                      style={{ background: checked ? 'var(--color-primary)' : 'transparent', color: checked ? 'var(--color-primary-foreground)' : 'transparent' }}
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                  </span>
                  <span className="flex h-4 w-full overflow-hidden rounded-control border" aria-hidden="true" style={{ borderColor: 'color-mix(in srgb, var(--color-ink) 12%, transparent)' }}>
                    {p.swatch.map((c, index) => (
                      <span key={`${c}-${index}`} className="h-full flex-1" style={{ background: c }} title={c} />
                    ))}
                  </span>
                  <span className="pms-helper block text-label text-ink-secondary">
                    {p.description}
                  </span>
                </Button>
              );
            })}
          </div>
    </Drawer>
  );
}
