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
- **Expense**: `POST expenses` with `[ref:local identifier]` at the end of `notes`, also when it is recorded with a
  connection, because an answer can be lost. The frontend hides it. Before sending again, it looks for that reference.
- **Expense payment**: `POST expenses/{id}/pay` with an exact `paymentDate`. Before sending, the frontend reads the
  expense: the same date and method mean that it is already recorded; another paid amount than the one known on the
  device is a conflict.

- **Reception of a purchase order**: `POST purchases/{id}/receive` with `{ items: [{ itemId, receivedQuantity }] }`,
  which **adds** the quantities. The queued operation `PURCHASE_RECEIVE` also keeps what the device knew to be received
  before. Before sending, the frontend reads the order: the same quantities as before mean that it can be sent; the
  quantities after, when an earlier attempt had no answer, mean that it is already recorded; anything else, or an order
  that is no longer open, is a conflict. Two devices sending at the very same instant are not covered: that needs an
  `operationUuid` on this endpoint, as for sales. The request has no field for the delivery time.

Purchase orders, suppliers, expenses, their categories and recurring expenses are copied to the device (`offline-records.service.ts`), at most every
five minutes. Creating, confirming or cancelling an order, changing or cancelling an expense, its bill, categories, and paying an occurrence without an expense need
the server.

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

Compared with the backend's code and `README.md` on 2026-12-23:

- **Overdue**: set by the backend every day at 06:05, for pending and partly paid expenses past their due date.
- **Partial payments**: `amount` is optional when paying. Without it, everything that remains is paid; a larger amount is
  reduced to what remains. `paidAmount` and `remainingAmount` are always in the answers.
- **Payment**: `paymentDate` is a date-time. The frontend asks for a day and sends noon, or nothing for today.
- **Cash payment**: recorded in the first open cash session, at the current time. Without an open session it is recorded
  nowhere, without an error.
- **Recurring expenses**: generated every day at 06:00, one occurrence at a time, until deactivated. `startDate` is the
  first occurrence. `endDate` is the payment deadline of that **first** occurrence, not the end of the series: the days
  between the two are given to every generated expense. The frontend
  calculates the current deadline and the next occurrence itself, because `nextDueDate` only moves at 06:00 or with a payment. It
  shows `nextDueDate` when it is later, which means that occurrences are paid in advance.
- **Changes** (`PUT`): an unpaid expense; for a recurring expense, only the description, the amount, the
  payment deadline and the link. An expense is refused once a payment is recorded. Changes, payments and cancellations of
  expenses are in the audit log; those of recurring expenses are not.
- **Attachments**: `POST …/{id}/attachment` receives one file (`multipart/form-data`, 10 MB for the whole request) and
  writes its address in `attachmentUrl`. `GET /files/{type}/{id}/{filename}` needs the token, so the frontend downloads
  the file itself instead of linking to it. It sends photos and PDF files only, and still opens addresses of other sites
  recorded earlier. The bill of an expense can no longer be added once a payment is recorded.
- **Paying a recurring expense** pays the oldest unpaid expense it created. If there is none, it pays the occurrence of
  `nextDueDate`, even before its date, with `POST /recurring-expenses/{id}/occurrences/{date}/pay` (same body as
  `POST /expenses/{id}/pay`): the backend creates the expense, moves `nextDueDate` and pays in one transaction, so the
  06:00 job does not create it again. Another date than `nextDueDate` is refused with `409`: a repeated request never
  pays the following occurrence. **Not in the backend yet on 2026-12-23.** As `recurringExpenseId` is not in the answers,
  that expense is recognized by its category, its description and the date of an occurrence: after changing one of them,
  it is no longer found. As soon as `ExpenseResponse` contains `recurringExpenseId`, the frontend uses it instead.
- **Missing in the answers**: `recurringExpenseId` and `createdBy`.

## Calculated by the frontend

The dashboard endpoint leaves several indicators at zero and reports are not all available, so both are calculated from
sales, expenses and salary payments (`libs/domain/business-rules/finance.ts`).

## Not available, therefore absent from the application

Product images, device management, notifications sent by the server, manager remuneration, PDF and Excel
exports, listing the contributions of partners.

## Known limits of the backend

- Audit logs cover sales and their payments, inventory validation and expenses only.
- A deactivated user keeps access until their access token expires (15 minutes), but can no longer renew it.
- CORS allows the mobile applications (`https://localhost`, `capacitor://localhost`) only if they are listed in
  `APP_CORS_ALLOWED_ORIGINS`.
