---
name: check-changes
description: Verify changes in this repository with formatting, lint, unit tests, builds and browser tests, and fix common failures. Use after changing code, before saying work is finished, before a commit, or when CI, lint, coverage, bundle budget or Playwright fails.
---

# Check changes

Run from the folder that contains `package.json`.

## While working

```sh
npx ng test web --watch=false --filter "Submission"                         # by test name
npx ng test web --watch=false --include "../../../libs/crud/**/*.spec.ts"   # by folder
npx playwright test e2e/offline.spec.ts -g "sells offline"                  # one browser scenario
```

`--include` is relative to `apps/web/src`: `libs/...` alone finds nothing.

## Before finishing

1. At the same time: `npm run format:check`, `npm run lint`, `npm run i18n:check`,
   `npm run test:coverage`.
2. `npm run build:web`, then `npm run build:mobile`. **Never run two builds at once**: it has exhausted this
   computer's memory. Build mobile too when `libs/` changed; its templates have no other check.
3. `npm run e2e`, after `build:web`. It tests `dist/web`, so without a fresh build it tests old code.

To run the same scenarios against a test copy of the real backend, serve `dist/web/browser` with `/api` forwarded to it
and set `E2E_BASE_URL`. They write data: never point it at the shop's API. They expect the demo records and a fresh
database, so a second run on the same data fails.

`npm run verify` does steps 1 and 2 one after the other. Everything together takes a few minutes at most.

## Common failures

| Symptom                                     | Cause and fix                                                                                                                       |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `libs/x may only import ...`                | Wrong layer. Move the shared code down; do not edit `LAYERS` or disable the rule.                                                   |
| `i18n:check` reports a text                 | Translate it in `libs/core/localization/fr.json`, or remove the entry when it is unused.                                            |
| Coverage below the threshold                | Add tests for the new behaviour. Do not lower `coverageThresholds` in `angular.json`.                                               |
| Initial bundle over budget                  | Something heavy is loaded at startup. Use `import()`; in `libs/shell`, import the confirmation service from `@cave/shared/confirm`. |
| Lint: file not found by the project service | A new file outside `apps/` and `libs/` must be in `tsconfig.tools.json`.                                                            |
| Test hangs or misses an update              | Change detection is signal-based. Use `until(() => ...)` from `@cave/testing`, not fixed delays.                                    |
| `http.verify()` reports an open request     | The page made a request the test did not answer.                                                                                    |
| Browser test cannot start                   | Port 4400 is in use, or Edge is not installed (used locally; CI uses Chromium and Firefox).                                         |

## Reporting

State what ran and its result. Native Android and iOS code is not compiled by any of these checks: a green run says
nothing about SQLite, secure storage, the camera or anything in `apps/mobile/android` and `apps/mobile/ios`.
