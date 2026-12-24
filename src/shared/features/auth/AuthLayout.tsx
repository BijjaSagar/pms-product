import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { BrandMark } from '../../components/brand/BrandShell';
import { BODY, HEADING } from '../../components/brand/brandStyles';

const FEATURES = [
  { label: 'Reservations', icon: Lucide.CalendarCheck },
  { label: 'Rooms', icon: Lucide.BedDouble },
  { label: 'Inventory', icon: Lucide.Boxes },
  { label: 'Reports', icon: Lucide.BarChart3 },
];

/** Hooks whose key is out, so the rack reads as a hotel with guests in it. */
const KEYS_OUT = new Set([102, 201, 204, 303, 402]);

/** The reception key rack: one hook a room, a floor a row. Decorative. */
function KeyRack() {
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] items-center border-l border-hairline bg-surface xl:flex" aria-hidden="true">
      <div className="grid w-full grid-cols-4 border-y border-hairline">
        {[4, 3, 2, 1].flatMap((floor) => [1, 2, 3, 4].map((n) => floor * 100 + n)).map((room) => (
          <div key={room} className="flex h-[clamp(112px,20vh,168px)] flex-col items-center border-b border-r border-hairline pt-5">
            <span className="h-2 w-2 rounded-full bg-ink-secondary/60" />
            {KEYS_OUT.has(room) ? (
              <span className="tnum mt-auto pb-3 text-label text-ink-secondary">{room}</span>
            ) : (
              <>
                <span className="h-4 w-px bg-ink-secondary/60" />
                <span className="flex h-16 w-10 flex-col items-center rounded-b-lg rounded-t-2xl bg-primary pt-2 text-primary-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-surface" />
                  <span className="tnum mt-3 text-label font-semibold">{room}</span>
                </span>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A full-screen 8 / 4 split shared by Sign in and Register. The left side is a quiet brand
 * panel with a key rack; the right side holds the form. From the large breakpoint up the page is exactly one
 * viewport tall and never scrolls. Below it the brand panel shrinks to a header strip and the page
 * scrolls normally, so the form stays reachable with the on-screen keyboard open or on a short
 * landscape phone.
 */
export function AuthLayout({ sectionLabel, children }: { sectionLabel: string; children: ReactNode }) {
  return (
    <div className={`flex min-h-dvh w-full flex-col bg-surface text-ink lg:grid lg:h-dvh lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden ${BODY}`}>
      {/* Brand side: 8 of 12 columns */}
      <aside
        className="relative flex flex-none items-center overflow-hidden border-b border-hairline bg-page px-5 py-4 sm:px-10 lg:col-span-8 lg:items-stretch lg:border-b-0 lg:border-r lg:px-16 lg:py-12"
        aria-label="About Hotel PMX"
      >
        <KeyRack />

        {/* Three rows: the logo on top, the headline exactly in the middle, the quote at the bottom. */}
        <div className="relative grid w-full grid-rows-[1fr_auto_1fr] lg:items-center">
          <div className="self-start">
            <BrandMark />
          </div>

          <div className="hidden max-w-md lg:block xl:max-w-lg">
            <h2 className={`text-[clamp(2.25rem,3.4vw,3.25rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink ${HEADING}`}>
              The front desk, rooms, billing and restaurant in one place
            </h2>
            <p className="mt-6 max-w-md text-[16px] leading-7 text-ink-secondary [@media(max-height:660px)]:hidden">
              For the staff on shift, from the first booking to the printed bill
            </p>
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 [@media(max-height:560px)]:hidden">
              {FEATURES.map(({ label, icon: Icon }) => (
                <li key={label} className="flex items-center gap-2 text-body font-medium text-ink">
                  <Icon size={16} className="text-ink-secondary" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

        </div>
      </aside>

      {/* Form side: 4 of 12 columns */}
      <main className="flex flex-1 items-start justify-center !bg-surface px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 sm:items-center sm:px-10 sm:py-10 lg:col-span-4 lg:min-h-0 lg:overflow-y-auto lg:px-14 lg:py-4">
        <section className="pms-animate-fade-in w-full max-w-[400px]" aria-label={sectionLabel}>
          {children}
        </section>
      </main>
    </div>
  );
}
