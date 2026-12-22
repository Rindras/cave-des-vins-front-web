# The backend API, as the frontend uses it

Written from the source code of the Spring Boot backend and checked against a running copy of it. The demo server in
`tools/mock-api` answers the same way. When the backend changes, change this file, the frontend and the demo server
together.

Paths are relative to `/api/v1` and listed in `API_PATHS` (`libs/core/configuration/constants.ts`).

## Format

| Backend                                                          | Application           | Converted in                                            |
| ---------------------------------------------------------------- | --------------------- | ------------------------------------------------------- |
| `{ "success": true, "data": …, "timestamp": … }`                 | The content of `data` | `libs/core/network/wire-format.ts`                      |
| Numeric identifiers                                              | Strings               | same                                                    |
| Date-times without a zone, in the server's local time            | UTC instants          | same, with `serverUtcOffset` (`+03:00`) in `app-config` |
| Decimal amounts                                                  | Whole Ariary          | `libs/data-access/api/adapters.ts`                      |
| Percentages (`25`)                                               | Basis points (`2500`) | same                                                    |
| Identifiers of related records only                              | Names as well         | `reference-names.service.ts`                            |
| `{ "success": false, "error": { "code", "message", "details" }}` | `AppError`            | `libs/core/network/app-error.ts`                        |

If the backend runs in another time zone, `serverUtcOffset` must follow, or every time shown is wrong.

- **Lists** accept `page` and `size` (200 at most) and nothing else. Searching, filtering and sorting are therefore
  done by the frontend, which loads all the rows it needs, 10 000 at most. Categories, roles, expense categories, cash
  registers, partners, settings and price histories are plain arrays.
- **Updates** ignore `null` and absent fields. The frontend sends the changed fields only.
- **Missing or expired token**: status 403 with an empty body. A refused permission is 403 with a body.
- **Unknown path**: status 500.
- **Error messages** are in English only. The frontend words known error codes itself, in the user's language
  (`libs/core/network/server-messages.ts`), and shows the backend's message for the others. It sends `Accept-Language`,
  which the backend can use later.
- **Writes are not idempotent**, except sales. The frontend never repeats one by itself, and says so when an answer is
  lost.

## Authentication

`POST auth/login` and `POST auth/refresh` answer `{ accessToken, refreshToken, permissions, … }`. A refresh token works
once. `POST auth/logout` revokes all the tokens of the user.

The refresh token arrives in the body, not in an `HttpOnly` cookie. On the web it is kept in memory only, so **reloading
the page asks for the password again**. The one exception is the restart that changes the language: the session is
written to IndexedDB just before it, and erased as soon as the same tab reads it (`restart.service.ts`). The mobile application keeps it in the Keychain or Keystore. For people who
remember the device it is also stored encrypted with a key derived from their password, so that work done offline can be
sent on reconnection.

Permission codes are in `libs/domain/business-rules/permissions.ts`. Reading employees and users requires
`USER_MANAGE`: without it, names appear as `#12`, and managers cannot prepare a salary payment.

## Sales and inventories made on a device

`sync/push` **must not be used**: it answers `SUCCESS` without recording anything. The queue is sent through the
ordinary endpoints, one operation at a time (`sync-api.service.ts`):

- **Sale**: `POST sales` with its `operationUuid`, then `POST payments`. If the answer was lost, the repeated sale is
  refused with `DUPLICATE_OPERATION`; the frontend then finds the recorded one and adds the payment only if it is
  missing.
- **Inventory**: `POST inventories` with the local identifier in `notes`, `POST …/items`, then `POST …/start`. An
  interrupted attempt is recognised by that note and continued.

| Outcome                                       | On the device                                  |
| --------------------------------------------- | ---------------------------------------------- |
| Recorded, or already recorded                 | Removed from the queue                         |
| 409, `INACTIVE_PRODUCT`, or a refused payment | Kept for a retry or a manager's decision       |
| Other 4xx                                     | Kept, marked as failed                         |
| 500                                           | Sent again, five times at most                 |
| No answer, 502, 503, 504, session ended       | Kept as it is, sent again at the next occasion |

The backend sets the prices itself. When its total differs from the amount collected, the sale is kept and a warning is
shown.

There is no change feed either: the catalogue is compared with the local copy, and stock follows the movements recorded
since the last run (`catalogue-api.service.ts`).

## Expenses

Compared with section 11 of the backend's `requirements.txt` on 2026-12-22:

- **Overdue**: the backend never sets `OVERDUE`. The frontend shows it for a pending expense whose due date has passed.
- **Payment**: `paymentDate` is a date-time. The frontend asks for a day and sends noon, or nothing for today.
- **Cash payment**: recorded in the first open cash session, at the current time. Without an open session it is recorded
  nowhere, without an error.
- **Recurring expenses**: generated every day at 06:00 until `endDate`, then deactivated.
- **Changes** (`PUT`): an expense while it is `PENDING`; for a recurring expense, only the description, the amount, the
  end date and the link. They are not written to the audit log.
- **Attachments**: `attachmentUrl` is the address of a document stored elsewhere. The backend receives no files.
- **Asked for, but missing in the backend**: partial payments, file upload, an audit entry for the changes, payments and
  cancellations of expenses. `recurringExpenseId` and `createdBy` are not in the answers.

## Calculated by the frontend

The dashboard endpoint leaves several indicators at zero and reports are not all available, so both are calculated from
sales, expenses and salary payments (`libs/domain/business-rules/finance.ts`).

## Not available, therefore absent from the application

Product images and attachments, device management, notifications sent by the server, manager remuneration, PDF and Excel
exports, listing the contributions of partners.

## Known limits of the backend

- Audit logs cover sales and their payments, inventory validation and the creation of expenses only.
- A deactivated user keeps access until their access token expires (15 minutes), but can no longer renew it.
- CORS allows the mobile applications (`https://localhost`, `capacitor://localhost`) only if they are listed in
  `APP_CORS_ALLOWED_ORIGINS`.
