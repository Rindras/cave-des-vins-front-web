---
name: align-api
description: Connect this frontend to the real Spring Boot API or fix a mismatch with it - differing paths, field names, payloads, error format, pagination, permissions, tokens or CORS. Use when given backend code, an OpenAPI/Swagger file or a failing request, or when setting API addresses for staging or production.
---

# Align with the backend

`docs/api-contract.md` describes how the backend really behaves, checked against its code. The backend may have changed
since. Evidence is its code, its OpenAPI file or a real response. If there is none, ask for it.

Do not sign in to the user's running API or write to it without their agreement: start a separate copy with an empty
in-memory database.

## Process

1. Compare the evidence with the contract and list the differences: path, method, field, type, error, permission.
2. For each one, decide which side changes. Small naming differences: adapt the frontend. Anything that weakens a
   guarantee below: the backend should change, so ask the user.
3. Change these together, or the tests will keep passing against the old assumption:
   the frontend code, `tools/mock-api`, `docs/api-contract.md`.
4. Run the `check-changes` skill, then try the flow against the real API if it is available.

## Where things live

| Difference                                        | Change                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Path                                              | `API_PATHS` in `libs/core/configuration/constants.ts`                                    |
| Envelope, identifiers, date-times                 | `libs/core/network/wire-format.ts`                                                       |
| Field names, amounts, body of a write, sort order | One entry of `ADAPTERS` in `libs/data-access/api/adapters.ts`                            |
| Page format, sorting or filter parameters         | `api-client.service.ts` and `local-query.ts` in `libs/data-access/api`                   |
| Error body or status meaning                      | `libs/core/network/app-error.ts`                                                         |
| Headers, token refresh                            | `libs/core/network/interceptors.ts`, `libs/core/auth`                                    |
| Permission codes                                  | Values in `libs/domain/business-rules/permissions.ts`                                    |
| Record fields                                     | `libs/domain/models`, then the features that use them                                    |
| Synchronization                                   | `libs/data-access/synchronization`; use the `add-offline-operation` skill                |
| Report identifiers                                | `libs/features/reports/report-catalogue.ts`                                              |
| API address                                       | `apps/{web,mobile}/src/environments`; the mobile ones are `example.invalid` placeholders |

If the backend's shape differs a lot from the models, convert it in `libs/data-access`. Do not spread backend names
through the features.

## Worth asking of the backend

The frontend works around these; when one is fixed, remove the workaround (`docs/api-contract.md` lists them all).

- `sync/push` recording operations, and payments accepting an identifier so that a repeated one is applied once.
- The refresh token in an `HttpOnly` cookie on the web. Never move it into JavaScript storage to avoid the new sign-in.
- 401 instead of an empty 403 for an expired token.
- Purchase prices omitted for people who may not see them. The frontend only hides.
- Search, sort and date parameters on lists, before the shop reaches 10 000 records of a kind.
- CORS for `https://localhost` (Android) and `capacitor://localhost` (iOS).

Check amounts and percentages with a real value after any change: a wrong scale looks plausible.

Do not commit real addresses with credentials, tokens or customer data, and do not put them in the demo data.
