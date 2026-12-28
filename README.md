# La Cave des Vins – frontend

Web (PWA), Android and iOS application of the shop: point of sale, stock, inventories, purchases,
finance and payroll. Sales and inventories keep working without a connection and synchronize later.
The functional specification is in [spec-front-web.md](spec-front-web.md).

Angular 22 · Angular Material (web) · Ionic + Capacitor (mobile) · Signals + RxJS · IndexedDB / SQLite

## Getting started

Requires Node 24.

```sh
npm install
npm run mock-api     # demo backend on http://localhost:8090
npm run start:demo   # web application on http://localhost:4201
```

Sign in as `admin`, `manager` or `cashier` with the password `demo-password`. `npm run start:mobile`
serves the mobile application in a browser on port 4300.

`npm start` uses the real Spring Boot API on port 9090 instead (`apps/web/proxy.conf.json`), on
http://localhost:4200. The two use different ports on purpose: a browser keeps one local database per address, so
demo sales waiting to be sent can never reach the real shop. How the real API behaves, and how the frontend works
around its limits, is described in [docs/api-contract.md](docs/api-contract.md).

`npm start` and `npm run start:demo` do not work offline: only a build has a service worker. To try the application
offline with the real API, use `npm run start:offline` (http://localhost:4202). On other devices, browsers only allow
this over HTTPS.

## Structure

```text
apps/web        Web layout and browser implementations of the platform services
apps/mobile     Ionic layout, native implementations (SQLite, Keychain/Keystore, camera), android/, ios/
libs/domain     Models and business rules: plain TypeScript, no framework
libs/core       Configuration, authentication, HTTP interceptors, platform interfaces
libs/data-access  API client, local databases, synchronization engine
libs/state      State shared by several features (catalogue, notifications)
libs/shared     UI components, forms, formatting, design tokens
libs/charts     Chart component (separate, so Chart.js is only downloaded where needed)
libs/crud       Generic list, details and form pages driven by a `ResourceDefinition`
libs/features   One folder per business feature, each loaded on demand
libs/shell      Routes and navigation shared by both applications
```

ESLint enforces which library may import which (`LAYERS` in [eslint.config.mjs](eslint.config.mjs)).
Features never import each other; whatever they share moves down a layer.

### Adding a feature

1. Create `libs/features/<name>/<name>.routes.ts`. For a list with details and a form, describe it with a
   `ResourceDefinition` and export `resourceRoutes(definition)`; write a page only for specific behaviour.
2. Add its path to `API_PATHS`, its route to `libs/shell/feature.routes.ts` with `online(...)` or
   `offlineCapable(...)`, and its menu entry to `libs/shell/navigation.ts`.

### Rules worth knowing

- **Money** is a whole number of Ariary. Use the functions in `business-rules/money.ts`; percentages are
  stored in basis points (2500 = 25%).
- **Dates**: instants are UTC; business dates are `YYYY-MM-DD` in the shop timezone. Use `Clock`.
- **Offline writes** go through `OperationQueueService.enqueue`, which stores the record and its operation
  in one transaction.
- **Online writes** go through `Submission`, which prevents double submissions. The backend
  applies a repeated request twice, so writes are never retried automatically.
- **The backend's format** (envelope, numeric identifiers, local date-times, field names) is converted in
  `libs/core/network/wire-format.ts` and `libs/data-access/api/adapters.ts` only. Features never see it.
- **Text** shown to users is written in English in `$localize` or `i18n`, with its French translation in
  `libs/core/localization/fr.json`. `npm run i18n:check` lists missing and unused translations.

## Languages

The application is in English and French, both included in the application, so changing language works without a
connection. It starts in the language of the device. The user can change it on the sign-in page, in the account menu
(web) or under "More" (mobile), and the choice is remembered on the device.

Changing language restarts the application, because texts are read once at startup. The session, the page and the cart
are carried over by `RestartService`; a form being filled in is not, so the user is asked first. Data entered in the shop, such as product and category names, is not translated.
Numbers and dates use the French format in both languages.

## Quality checks

| Command          | Purpose                                                                       |
| ---------------- | ----------------------------------------------------------------------------- |
| `npm run verify` | Formatting, lint, translations, unit tests with coverage, both builds         |
| `npm run e2e`    | Browser scenarios on the production web build (run `npm run build:web` first) |

A pre-commit hook checks changed files, and [CI](.github/workflows/ci.yml) runs everything.

## Environments

`apps/*/src/environments` holds one file per environment, selected with
`ng build web --configuration staging`. **The mobile API addresses are placeholders** and must be set before
a release.

## Mobile builds

```sh
npm run cap:sync                       # builds and copies the application into android/ and ios/
cd apps/mobile && npx cap open android
```

iOS needs a Mac with Xcode. Run `npm run cap:sync` there once, because the Swift package links cannot be
created on Windows without symbolic-link permission. Release signing, store icons and splash images have to
be provided.
