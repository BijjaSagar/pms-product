# Hotel PMX web app

A React + TypeScript front end for a hotel property management system: reservations, room calendar, front desk, rates and channel distribution, folios and billing, housekeeping, petty cash, point of sale, support tickets, night audit, reports and staff management.

## Backend

Most screens call `pms-backend` (`npm run start:dev` there): accounts, owners, properties, Settings, guests, reservations, holds, front desk, Form III, rate plans, folios and invoices, housekeeping, petty cash, point of sale, support tickets and the activity log. Set `VITE_API_URL` in `.env.local` to its address **including the `/api/v1` prefix**, e.g. `http://localhost:3000/api/v1`. Forgot password is not available yet.

These screens still use sample data in memory: the channel manager, Payments, Invoices, Night audit, the reports, and rate restrictions, promotions and the rates log. Channel manager, Payments, Invoices, Night audit and the reports show a preview notice. The state of every page is in the Module and Page Inventory in `pms-backend/docs`.

- `src/shared/mocks/` holds all demo data; `store.ts` is the interactive store, laid out around today's date (`BUSINESS_DATE` in `catalog.ts`, the same clock the dashboard and arrivals use).
- `src/shared/services/` holds the API the screens call. Each method calls the server or, for the screens above, reads and changes the store.
- **Changes made on sample data reset when you reload the page.** The signed-in session, colour theme and sidebar state are kept in the browser.
- Report CSV exports are generated in the browser. The activity log is exported by the server.

## Accounts

Anyone can create an Owner account from the sign-in page and gets an owner company of their own. All other accounts are created from above, each level by the one over it:

| Level | Created by | Works from |
| --- | --- | --- |
| Super Super Admin | `npm run seed` in `pms-backend` | Platform console: users, where each is given the Relationship Manager, Support or Owner role (an Owner joins or starts an owner company); approvals; properties; activity log |
| Relationship Manager (a user with the role RM) | Super Super Admin, from Users | Manager console: their owners (up to their limit, default 10) and those owners' properties |
| Owner (several people per company) | Super Super Admin or the manager | Owner console: one view across the company's properties, add properties, add colleagues |
| Support | Super Super Admin | Support desk: tickets |
| Property Admin and department staff | Owner, manager, or a Property Admin | The property's hotel workspace; the menu follows the department role |

Each new account gets a temporary password, shown once, and must replace it at first sign-in.

## Development

```bash
npm install
npm run dev            # start the Vite dev server
npm run build          # type-check and produce a production bundle in dist/
npm run lint           # run ESLint plus the palette guard
npm run check:palette  # check colours only
npm run preview        # serve the production bundle locally
```

The production bundle in `dist/` is self-contained and can be served from any static host. Every page has its own address, so the host must answer an address it does not know, such as `/reservations`, with `index.html`.

## Colour palette

The UI is light-only and uses one controlled palette. Do not add bespoke accents when styling a screen.

- **Theme accent:** `primary`, `primary-hover`, `primary-active`, `dark-accent` and `soft`. These follow the active preset (nine presets in `src/shared/theme/presets.ts`).
- **Status tones:** `success`, `info`, `warning`, `danger` and `neutral`. Each exposes `-bg`, `-text`, `-border` and `-foreground` tokens and is fixed across presets. Use them for state, not decoration.
- **Neutrals:** `page`, `surface`, `elevated`, `muted-surface`, `hover-surface`, `ink`, `ink-secondary`, `ink-muted`, `ink-disabled`, `border` and `divider`.
- **Charts and inline styles:** import `TONE_VARS` or `CHART_COLORS` from `src/shared/theme/tone.ts` instead of writing hex values.

Stock Tailwind palette utilities (`bg-slate-100`, `text-emerald-600`), raw hex or rgb values and `dark:` variants fail `npm run check:palette`. Legitimate brand marks (OTA logos, preset definitions, design-token files) are allowlisted in `scripts/check-palette.mjs`. A one-off brand colour can be marked with a `palette-allow` comment on the line above:

```tsx
{/* palette-allow: Partner brand colour */}
<span className="bg-[#003580]">B</span>
```

## Project structure

```
src/
  main.tsx                React root
  index.css               Tailwind entry and shared component classes
  app/                    App.tsx: providers, sign-in gate, chooses super admin or customer
  console/                the console for the Super Super Admin, Relationship Managers, Support and owners
    ConsoleShell.tsx
    layout/               console sidebar, header, per-role navigation
    features/             approvals, dashboard, onboarding, ota-channels, owners, properties,
                          property-settings, tasks, users
  customer/               the hotel workspace (property staff)
    HotelWorkspace.tsx
    layout/               hotel sidebar, header and their menus
    features/             analytics, dashboard, distribution, finance, front-desk, guests, housekeeping,
                          inventory, petty-cash, property-picker, reservations, rooms, settings
  pos/                    the point-of-sale interface for POS accounts
  shared/                 used by both sides
    components/           brand, feedback, layout (account menu), ui
    navigation/           the address of the page on show, Back and Forward
    features/             activity-log, auth (one sign-in for everyone), property-setup (setup wizard),
                          staff (team and roles), support (tickets)
    config/               hotel views, sections, permissions
    services/             one <domain>Api.ts per domain: the server, or the in-memory store
    mocks/                all dummy data and the in-memory store
    hooks/ lib/ theme/ types/ utils/
scripts/check-palette.mjs palette guard
```

`console/` and `customer/` never import each other, and `shared/` imports neither. A screen goes in its side's `features/<domain>/` folder; anything both sides need goes in `shared/`. Components are `PascalCase.tsx`, other modules `camelCase.ts`, folders `kebab-case`.

For the rules agents and contributors follow in this repository, see `AGENTS.md`.
