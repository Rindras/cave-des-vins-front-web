---
name: align-api
description: Connect this frontend to the real Spring Boot API or fix a mismatch with it - differing paths, field names, payloads, error format, pagination, permissions, tokens or CORS. Use when given backend code, an OpenAPI/Swagger file or a failing request, or when setting API addresses for staging or production.
---

# Align with the backend

`docs/api-contract.md` is what the frontend **assumes**. It was written without seeing the backend, so do not present it
as the truth. Evidence is the backend's code, its OpenAPI file or a real response. If there is none, ask for it.

## Process

1. Compare the evidence with the contract and list the differences: path, method, field, type, error, permission.
2. For each one, decide which side changes. Small naming differences: adapt the frontend. Anything that weakens a
   guarantee below: the backend should change, so ask the user.
3. Change these together, or the tests will keep passing against the old assumption:
   the frontend code, `tools/mock-api`, `docs/api-contract.md`.
4. Run the `check-changes` skill, then try the flow against the real API if it is available.

## Where things live

| Difference                                | Change                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| Path                                      | `API_PATHS` in `libs/core/configuration/constants.ts`                                    |
| Page format, sorting or filter parameters | `libs/data-access/api/resource-api.service.ts`, one place for every list                 |
| Error body or status meaning              | `libs/core/network/app-error.ts`                                                         |
| Headers, token refresh                    | `libs/core/network/interceptors.ts`, `libs/core/auth`                                    |
| Permission codes                          | Values in `libs/domain/business-rules/permissions.ts`                                    |
| Record fields                             | `libs/domain/models`, then the features that use them                                    |
| Synchronization                           | `libs/data-access/synchronization`; use the `add-offline-operation` skill                |
| Report identifiers                        | `libs/features/reports/report-catalogue.ts`                                              |
| API address                               | `apps/{web,mobile}/src/environments`; the mobile ones are `example.invalid` placeholders |

If the backend's shape differs a lot from the models, convert it in `libs/data-access`. Do not spread backend names
through the features.

## The backend must provide

- Each `Idempotency-Key` and each `operationUuid` applied only once, even when a request is repeated after a lost answer.
- One acknowledgment per synchronized operation, with a business refusal as `CONFLICT` and not as an HTTP error for the
  whole batch.
- Permission checks on every endpoint, with cost fields omitted when the user lacks `COST_VIEW`. The frontend only hides.
- Money as whole Ariary and percentages as basis points. Check this with a real value: a wrong scale looks plausible.
- On the web, the refresh token only in an `HttpOnly` cookie. Never move it into JavaScript storage to work around a
  cookie or CORS problem.
- CORS for `https://localhost` (Android) and `capacitor://localhost` (iOS).

Do not commit real addresses with credentials, tokens or customer data, and do not put them in the demo data.
