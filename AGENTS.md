# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this project is

Hotel PMX: a React 19 + TypeScript front end for a hotel property management system. Accounts, the chain of owners and properties, property setup, Settings (details, terms, policies, cancellation, amenities, room categories, meal plans, team), guests, reservations, room holds, the front desk (check-in, check-out, holds, Rooms for arrivals, Form III), rate plans and packages, folios and server invoices, housekeeping, petty cash, the point of sale, support tickets, the activity log, the room list and the OTA channel list (with each property's enabled channels) call `pms-backend` (`src/shared/services/http.ts`, `VITE_API_URL`, which must include the `/api/v1` prefix, e.g. `http://localhost:3000/api/v1`); **the channel manager, Payments, Invoices, Night audit, the reports, and rate restrictions, promotions and the rates log still run on sample data held in memory**.

Four roles share one sign-in (everyone is a user; the role decides the screen), in a chain of responsibility: **SUPER_ADMIN** (Super Super Admin, the platform owner) → **RM** (Relationship Manager, looks after up to a configurable number of owners) → **OWNER** (a person who signs in for an owner company; a company has several people) → **STAFF** (works at one property with a department role: Property Admin, Front Office, Housekeeping, Laundry & Linen, POS & Kitchen, Accounts / Revenue). The first three work from the console (`src/console/`, with navigation per role) and "Open" a property to enter its hotel workspace (`src/customer/`); STAFF go straight to their property. `src/app/App.tsx` picks between them from `me.user.role`. Accounts are created top-down, except that anyone can sign themselves up as an OWNER on the Create account form, reached from Sign in without changing the address (`POST /auth/register`), which gives them an owner company of their own. A property is not usable when it is added: the owner submits it (details, categories, floors and rooms), the Super Super Admin reviews it under Approvals, gives its owner a Relationship Manager and issues a 16-character activation key (shown once, handed over outside the system), and the owner enters that key on Properties to activate it; only then can its Property Admin be appointed and the hotel workspace opened (`status` on each property: `PENDING_REVIEW`, `REJECTED`, `PENDING_ACTIVATION`, `ACTIVE`). What a person may do inside a property comes from `me.permissions`, sent by the server, never decided in the UI. There is no router: signed-out pages are chosen from the path (`src/shared/features/auth/authPage.ts`), so static hosting needs an SPA fallback to `index.html`.

Screens call `<domain>Api` objects in `src/shared/services/`. Server-backed ones call `pms-backend`; the rest read and change the store in `src/shared/mocks/`, and those changes reset on reload. `PREVIEW_VIEWS` in `customer/HotelWorkspace.tsx` lists the screens that still show the preview notice; take a screen off it when the server backs it. Only the session, theme and sidebar state are kept in the browser. There are no demo accounts: the first Super Super Admin comes from `npm run seed` in `pms-backend`.

## Stack (keep these versions; do not upgrade without a reason)

- React 19.2, react-dom 19.2
- TypeScript 6 (`tsconfig.app.json` for app code, `tsconfig.node.json` for tooling)
- Vite 8 with `@vitejs/plugin-react`
- Tailwind CSS 4.3 through `@tailwindcss/vite` (no `tailwind.config`; theme lives in `src/index.css` and `src/shared/theme/tokens.css`)
- Astryx (`@astryxdesign/core` 0.7, with `@stylexjs/stylex`) for the controls, drawn inside the shared parts
- lucide-react for icons
- ESLint 10 with react-hooks and react-refresh plugins

Every page has its own address, held by the browser's history through `src/shared/navigation/address.ts`: `/reservations`, `/new-reservation/<id>`, `/settings/<section>`. A page never keeps which page, section or record is open in `useState`: a shell reads it with `useAddress`, a page with sections uses `useSection`, and an opened record goes in the address with `open(pathOf(...))`. Tabs inside a page, filters and page numbers use `useKept`, so they are as they were after Back. A button that returns uses `back`, and a finished form uses `leave`. There are no breadcrumbs.

Do not add dependencies for something the project already does. Do not add a state library, a router or a second component library, and do not write StyleX in this project. Do not add network calls beyond the account and setup ones unless the task asks.

## Commands

```bash
npm install
npm run dev            # Vite dev server
npm run build          # tsc -b, then vite build into dist/
npm run lint           # eslint . and the palette guard
npm run check:palette  # colour guard only
npm run preview        # serve dist/
```

Run `npm run lint` and `npm run build` before reporting a task as done. Say plainly in the report if either could not be run.

## Layout

```
src/
  main.tsx                React root
  index.css               Tailwind entry and shared component classes
  app/                    App.tsx: providers, sign-in gate, chooses super admin or customer
  console/                the console for the Super Super Admin, Relationship Managers and owners
    ConsoleShell.tsx
    layout/               console sidebar, header, per-role navigation (consoleNav.ts)
    features/             approvals, dashboard, onboarding, ota-channels, owners, properties,
                          property-settings, tasks, users
  customer/               the hotel workspace (property staff)
    HotelWorkspace.tsx
    layout/               hotel sidebar, header and their menus
    features/             analytics, dashboard, distribution, finance, front-desk, guests, housekeeping,
                          inventory, petty-cash, property-picker, reservations, rooms, settings
  pos/                    the point-of-sale interface (own title bar); only POS accounts use it, signing in on the same page as everyone
  shared/                 used by all sides
    components/           brand, feedback, layout (account menu), ui
    navigation/           the address of the page on show, Back and Forward
    features/             activity-log (one screen for every role), auth (one sign-in for everyone), property-setup (setup wizard), staff (team and roles)
    config/               hotel views, sections, permissions
    services/             one <domain>Api.ts per domain: the server, or the in-memory store
    mocks/                all dummy data and the in-memory store
    hooks/ lib/ theme/ types/ utils/
scripts/check-palette.mjs palette guard
```

Rules for placing code:

- `console/` and `customer/` never import each other; `shared/` imports neither. Only `app/` composes the two.
- A new screen goes in its side's `features/<domain>/` and is lazy-loaded.
- Sub-parts of one screen stay in a sub-folder of that feature (for example `reservations/new-reservation/`).
- Anything used by two or more features moves to `shared/components/` (UI), `shared/utils/` (logic) or `shared/services/` (data access). Do not copy code between feature folders.
- Components are `PascalCase.tsx`, other modules `camelCase.ts`, folders `kebab-case`.
- Do not create re-export files that only forward another module. Import from the module that defines the symbol.
- Do not keep dead code. Delete unused exports, components and imports in the same change that makes them unused.

## Styling rules

- Colours come from theme tokens only (`primary`, `soft`, `surface`, `ink`, `border`, the five status tones). `bg-primary` and `text-primary` read `--color-primary-fill` and `--color-primary-text`, which keep white text on a button and small coloured text at 4.5:1 or more in all nine presets; use the classes, not `var(--color-primary)`, wherever text is involved. No coloured bar down one side of a card, chip or menu entry, and no small label above a title. Stock Tailwind palette shades (`bg-slate-100`), raw hex and `dark:` variants fail `npm run check:palette`. A brand colour that must stay may be marked with a `palette-allow` comment on the line above.
- Build every screen from the shared parts, in this order: `PageHeader` (h1, subtitle, badge, actions), `SummaryStrip` for figures, `FilterToolbar` or `FilterChips` straight on the page, then `Card`s. The page wrapper is `pms-page` and card and form grids use `gap-3`. The page title is the same words as its menu entry.
- A card is `Card` (`pms-card pms-pad`) with `CardTitle` as its header row. Put `TableContainer` as a direct child of the card so the table runs to its edges; do not pad `th` or `td` per screen. Lists inside a card are `<ul className="pms-rows">`, not boxes in boxes.
- Inside a card or dialog: `pms-panel` groups fields (`pms-panel-sunken` for a read-only summary), `pms-notice` with a tone shows a message, `pms-choice` (`is-on`, `is-off`) is one of several to pick, `pms-toggle-row` is a setting with a switch, `pms-dock` is a save bar and `pms-icon-quiet` a frameless icon button. An empty list shows `OpsEmpty`.
- The shared parts in `src/shared/components/ui` are built on Astryx. Pages use the parts and never import `@astryxdesign/core` themselves (the phone menu in `customer/layout/Sidebar.tsx` is the one exception). `src/shared/theme/astryx.css` points Astryx's variables at our theme tokens, so every theme recolours it; fix a look there, not on a page. Do not run `astryx init` and do not add its `<Theme>` provider.
- Form controls are `TextField` (also dates and times), `NumberInput`, `SelectField`, `Checkbox`, `RadioChoices` and `Switch`, each inside a `Field` for its label, hint, error and required mark. Tables use the parts in `table.tsx`. Plain HTML controls stay only for files, colours and the cells of the calendars and rate grids, where hundreds of them must stay fast.
- Buttons come from `Button` and `IconButton`. A page or dialog has one primary button; actions in table rows and on work cards are secondary. A button that only opens a confirmation is secondary too; solid red (`danger`) is for the confirming button. Confirm buttons in a dialog carry words only, no icon.
- Controls share one height, `--control-h` (36px on touch screens, 32px with a mouse, 24px inside a `pms-table`), and one corner, `--radius-control`. Do not set a different height or corner per screen.
- The app is dense on purpose: as much as possible fits without scrolling. Text is small and the same everywhere: h1 18px `text-disp3`, large figures 16px `text-disp2`, `SummaryStrip` figures 16px too, card titles 14px `text-title font-semibold`, group headings and body 13px `text-body`, labels, badges and helper text 12px `text-label`, sign-in titles 24px `text-disp1`. Nothing is smaller than 12px, except the two initials in an avatar. Sentence case, no full stop after a title, subtitle or hint of one sentence.
- Gaps stay small and the same everywhere: 16px between cards (12px on a phone; `index.css` sets this, keep `gap-3` in the markup), 12px between fields, 8px between controls in a row, 12px card padding, table rows 36px. Spacing sits on a 4px grid. Every side menu is `--rail-w` wide (`--rail-min-w` when it shows icons only) and every top bar `--bar-h` high; their shared pieces are in `src/shared/components/layout/Rail.tsx`. A name and its code go on one line with `pms-pair`. Do not add empty space, `min-h` or `max-w` to a page.
- Buttons come in two sizes, and only `index.css` and `tokens.css` set them. Everywhere outside a table a button is `--btn-h`, the same as "New booking" in the top bar: 32px with a mouse, 36px on touch, 13px semibold, 12px side padding. In a row of a table (`pms-table`) or of a ruled list (`pms-rows`, or `pms-row` on a single row) it is 24px, 12px semibold, without a frame; a list keeps the larger size on touch. Never give a `Button` or `IconButton` its own height, padding or text size, and never draw an action as an underlined text link: use `secondary`.
- Every page uses the whole window. Lists and tables take the full width, short cards stand side by side in a grid and end on one line, and cards of unequal height go in two `flex flex-col gap-3` columns inside that grid. The last card, grid, table or empty message of a page grows to the bottom by itself; when a save bar or a hidden phone list stands under it, or it is wrapped in something else, put `pms-fill` on it. A page with its own section list (Settings, Rate management, POS settings) is `pms-side`. A list of things with a few facts each is one card of `pms-rows`, not a grid of loose small cards.
- Dates and times are written by `showDate`, `showDay`, `showTime`, `showDateTime` and `showRange` in `src/shared/utils/date.ts` ("25 Dec 2026", "01:05 PM"). Do not format a date in a screen.
- Nothing to show is `OpsEmpty` (icon, title, hint, action) or, inside a card or table that has its own title, one quiet line of `EmptyNote`. A strip at the foot of a card is `pms-card-foot`.
- Wording: sentence case for titles, labels and buttons; British spelling; no full stop at the end of a subtitle, hint or empty message; the page title is the same as its menu entry; required fields have the `required` mark and optional ones say nothing.
- Text sizes come only from the ladder above (`--fs-*` in `src/index.css`), the same at every width. Do not add fixed pixel sizes per screen.
- Layout must work at 320px, 768px, 1024px, 1280px, 1440px and 1920px. Check each band you touch. Do not let content overflow horizontally: wide tables go inside `TableContainer`.
- Use `lg:max-[1439px]:` style ranges when a desktop rule must not also apply to large screens. Stacked variants at the same breakpoint have no guaranteed order.

## Code rules

- TypeScript strict. Avoid `any`; if one is unavoidable, add a comment that says why.
- Functional components and hooks only. Keep components small; extract logic that is not rendering into `utils/` or a hook.
- All demo data lives in `shared/mocks/`. Screens read counts, dates, guests, rooms and folios from the store through `shared/services`. Do not type a record, a count or a date into a component, and do not add a second copy of a dataset.
- Notices, KPIs and calendar rooms are derived from the store (`shared/services/notices.ts`, the header effect, `room-calendar/calendarData.ts`).
- User-visible failures show a toast or an inline message through the existing `toast` helper. Do not swallow errors silently.
- Comments explain why, not what. Remove comments that describe code that no longer exists.

## Verification checklist

1. `npm run lint` passes (ESLint and palette guard).
2. `npm run build` passes (type check and bundle).
3. Open the changed screen at 320px, 768px, 1280px and 1920px. Check for horizontal scrolling, clipped text and overlapping controls.
4. Check the browser console for errors while navigating the changed screen.

## Do not

- Do not commit `.env` files or credentials. Temporary passwords are shown once by `CredentialsDialog` and never stored or logged.
- Do not edit `dist/` by hand; it is generated.
- Do not change the demo session or seed data unless the task asks for it. The business date is today (`BUSINESS_DATE` in `shared/mocks/catalog.ts` is `todayIso()`); never hardcode a date as "today".
- A server property is taxed by the server's own rules, which the booking form reads through `taxApi.rules`; only the demo store uses a flat rate. Do not type a rate into a screen. A server booking's saved total includes its tax.
- A step on a server property's stay (check-in, check-out, extend, a payment) goes to `pms-backend` first through `saveOnServer` or its own endpoint, and only then changes the store.
- Do not upgrade major versions of React, Vite or Tailwind as a side effect of another task.
