# API contract expected by the frontend

The specification names the endpoints but not their payloads. This is what the frontend assumes; the mock
server in `tools/mock-api` implements it. Check it against the Spring Boot API and adapt either side.

Paths are relative to `/api/v1` and listed in `API_PATHS` (`libs/core/configuration/constants.ts`). Types are
in `libs/domain/models`.

## Conventions

- **Identifiers** are strings. Sales and inventories receive a UUID from the device.
- **Amounts** are JSON integers in Ariary. **Percentages** are basis points.
- **Lists** accept `page` (from 0), `size`, `sort=field,asc|desc`, `search`, `from`, `to` and the filters
  of the screen, and answer `{ "content": [...], "totalElements": 42 }`.
- **Errors** answer `{ "code", "message", "fieldErrors": { "sku": "Already used" } }` with status 400/422
  (validation), 401, 403, 404 or 409 (business conflict). `message` is shown to users, except for 5xx.
- **`Idempotency-Key`** accompanies every POST and PUT. The frontend repeats a request with the same key
  after a connection failure, so the backend must apply a key only once.
- **`X-Correlation-Id`** accompanies every request.
- **Actions** are `POST /{resource}/{id}/{action}`: `activate`, `deactivate`, `pay`, `cancel`, `close`,
  `approve`, `validate`, `revoke`, `receptions`.
- **Files** are sent as `{ "fileName", "contentType", "contentBase64" }`, 5 MB at most.
- Fields the user may not see, such as `purchasePrice` without `COST_VIEW`, must be omitted by the backend.

## Authentication

| Request                                                                                     | Answer                                |
| ------------------------------------------------------------------------------------------- | ------------------------------------- |
| `POST auth/login` `{ username, password, deviceId, rememberDevice, refreshTokenTransport }` | `{ accessToken }`                     |
| `POST auth/refresh` `{ deviceId, refreshToken }`                                            | `{ accessToken }`                     |
| `POST auth/logout` `{ refreshToken }`                                                       | 204                                   |
| `GET auth/me`                                                                               | `UserProfile`, with its `permissions` |

With `refreshTokenTransport: "cookie"` (web) the refresh token is an `HttpOnly; Secure; SameSite=Strict`
cookie. With `"body"` (native) it is returned as `refreshToken`. Refresh tokens rotate on every use.

A 401 with code `DEVICE_REVOKED` or `USER_DISABLED` also erases offline access on the device.

Permission codes are listed in `libs/domain/business-rules/permissions.ts`.

Native applications call the API from `https://localhost` (Android) and `capacitor://localhost` (iOS); CORS
must allow both.

## Synchronization

`POST sync/push` receives `{ deviceId, operations: [{ operationUuid, operationType, entityType, entityId,
payload, clientTimestamp }] }`, 25 operations at most, and answers one acknowledgment per operation:

| `outcome`   | Meaning                                          | On the device                            |
| ----------- | ------------------------------------------------ | ---------------------------------------- |
| `APPLIED`   | Recorded; `reference` is the official number     | Removed from the queue                   |
| `DUPLICATE` | This UUID was already applied                    | Same as `APPLIED`                        |
| `CONFLICT`  | Refused for a business reason given in `message` | Kept for a retry or a manager's decision |
| `REJECTED`  | Invalid                                          | Kept, marked as failed                   |
| `RETRY`     | Temporary problem                                | Sent again, five times at most           |

`operationType` is `SALE_CREATE` or `INVENTORY_SUBMIT`. The backend takes the user from the token, never from
the payload.

`GET sync/pull?cursor=` answers `SyncChanges`: products and categories changed since the cursor, deleted
identifiers, the next cursor and `hasMore`.

## Reports

`GET reports/{id}?from&to` answers `{ columns, rows }`. `POST reports/{id}/exports` `{ format, from, to }`
starts an export; the frontend polls `GET reports/exports/{exportId}` until `READY`, then downloads
`GET reports/exports/{exportId}/file`. Report identifiers are in `libs/features/reports/report-catalogue.ts`.
