---
name: add-feature
description: Add or extend a business module in this app (a new list, details page, form, record action, filter, or custom screen), including its route, menu entry, permission, API path and demo backend. Use when asked to add a screen, page, field, column, button or module. For work that must be saved without a connection, use add-offline-operation as well.
---

# Add or extend a feature

Most screens need no page of their own: `libs/crud` renders list, details and form from a
`ResourceDefinition`. Write a component only for behaviour the definition cannot express.

## Choose the approach

| Need                                            | Do                                                                       | Example to copy                                |
| ----------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------- |
| List, details, simple form                      | A `ResourceDefinition` only                                              | `libs/features/suppliers/suppliers.routes.ts`  |
| Button that changes a record (`POST {id}/verb`) | `actions` in the definition                                              | `libs/features/cash-management/cash.routes.ts` |
| Several resources under one menu                | Child routes, the `''` one last                                          | `libs/features/cash-management/cash.routes.ts` |
| Form with calculations or several steps         | A page using `buildForm`, `readForm`, `remoteData`, `Submission`         | `libs/features/payroll/salary-payment.page.ts` |
| Replace only the creation screen                | `createLink`, plus a `new` route in the 2nd argument of `resourceRoutes` | `libs/features/purchases/purchases.routes.ts`  |

The available options are in `libs/crud/resource.ts`, field types in `libs/shared/forms/field.ts`, and column
formats in `libs/shared/utilities/formatter.service.ts`. Read those before inventing something.

## Steps for a new module

1. **Model**: interface in `libs/domain/models`, exported from its `index.ts`. Calculations go in
   `libs/domain/business-rules` as plain functions with tests.
2. **Path**: add it to `API_PATHS` in `libs/core/configuration/constants.ts`.
3. **Permission**: reuse one from `libs/domain/business-rules/permissions.ts` if it fits. A new one is a
   backend decision: add it there and to `ALL` in `tools/mock-api/data.mjs`, and tell the user.
4. **Feature**: `libs/features/<name>/<name>.routes.ts` with a default export of routes.
5. **Route**: `libs/shell/feature.routes.ts`, with `online(...)`. Use `offlineCapable(...)` only if every
   screen in it works from the local database.
6. **Menu**: `libs/shell/navigation.ts`. Web and mobile both read this list. Use the same permission as the
   route.
7. **New status codes**: add label and colour to `libs/shared/utilities/labels.ts`; otherwise it
   shows as a grey, untranslated version of the code.
8. **Demo backend**: see below.
9. **Format**: if the backend's fields differ from the model, or only carry identifiers, add an entry to
   `ADAPTERS` in `libs/data-access/api/adapters.ts`. Never convert in the feature.
10. **Contract**: record any new endpoint, payload or action in `docs/api-contract.md`.
11. **Tests**, then the `check-changes` skill.

## Demo backend (`tools/mock-api`)

- Add an array to the object returned by `seed()` in `data.mjs`, in the backend's own format (numeric identifiers,
  local date-times).
- Add one line per endpoint to `ROUTES` in `server.mjs`: method and path, required authority, what it does.
  `null` as authority accepts any signed-in user.
- Copy the behaviour of the real backend, limits included. An endpoint that only exists here hides a failure.

## Rules that are easy to break

- Features never import each other. Move shared code down to `state`, `shared` or `crud`. The allowed
  imports are `LAYERS` in `eslint.config.mjs`; do not loosen them to make an import pass.
- Money is a whole number of Ariary (`type: 'money'`). Percentages are basis points: `type: 'percent'` already
  converts, so do not multiply by 100 again.
- Use `Clock` for the current time and business dates, not `new Date()`. The shop timezone is
  `Indian/Antananarivo`; the `Africa/Antananarivo` written in the spec is invalid and throws.
- Every write goes through `Submission`, provided **by the component** (`providers: [Submission]`). The backend
  applies a repeated request twice, so never retry one automatically.
- A field `permission` only hides: the backend sends the value anyway. Copy the permission of the purchase price in
  `products.routes.ts` for costs and margins.
- Dates are `type: 'date'` and months `type: 'month'` in a definition. In a custom template use `matDatepicker` with
  `cdvCalendar` or `cdvMonthCalendar`, and add `CALENDAR_PROVIDERS` to the component. Values stay `YYYY-MM-DD` text.
- User-visible text is English, in `$localize` in TypeScript and `i18n` in templates. Run `npm run i18n:check`: it prints
  the identifier of each text without a translation. Add the French to `libs/core/localization/fr.json`, and keep the
  `{$...}` placeholders. Changing an English text changes its identifier.
- Show backend error codes through `libs/core/network/server-messages.ts`: the backend's own messages are in English only.
- Components are standalone and rely on signals (the app has no zone.js): state changed outside a signal does
  not refresh the screen. Do not subscribe manually when `remoteData` or `toSignal` will do.
- Selectors start with `cdv-`.

## Tests

- Definition only: `libs/crud` already covers the generic pages. Add a scenario to
  `e2e/management.spec.ts` if the flow matters to the business.
- Custom page or service: a `*.spec.ts` beside it using `provideTesting()`, `aUser()` and `until()` from
  `@cave/testing`. `libs/crud/resource-details.spec.ts` shows a page tested against HTTP.
