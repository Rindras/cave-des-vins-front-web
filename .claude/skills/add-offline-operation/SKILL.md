---
name: add-offline-operation
description: Change what this app stores or sends while offline - a new queued operation type, a new local store, a changed sale or inventory payload, or synchronization behaviour (retry, conflict, pull). Use whenever a change touches OperationQueueService, SyncEngineService, LocalDatabase, IndexedDB or SQLite.
---

# Offline work and synchronization

A mistake here loses or duplicates a sale. Read `libs/data-access/synchronization/operation-queue.service.ts`
and `sync-engine.service.ts` before editing.

## Guarantees to preserve

1. **Saved together**: the record and its operation are written in one `commit`. Never save one, then the other.
2. **Applied once**: `operationUuid` is created once in `enqueue` and never regenerated, including on retry.
3. **Nothing disappears silently**: an operation leaves the queue only when acknowledged (`APPLIED`,
   `DUPLICATE`) or when a manager discards it with a reason.
4. **Own work only**: a user's operations are sent only in that user's confirmed online session.
5. **Stock is derived**: displayed stock is the server value minus pending sales
   (`libs/domain/business-rules/stock.ts`). Do not lower `availableStock` when a sale is queued; it would be
   counted twice.
6. **Pull is resumable**: the cursor is committed with the data it covers.

## Add an operation type

First confirm with the user that it really must work offline. It needs backend support, and refusals arrive
later, when the person may have left.

**The compiler will not find these places for you.** Existing code tests for `SALE_CREATE` and treats
_everything else_ as an inventory:

- `libs/domain/enums/index.ts`: add it to `OperationType`.
- `operation-queue.service.ts`: `entityStatus` (status and official number shown on the record) and `discard`
  (what giving up means). Turn the two-way tests into a `switch` over the type, with no default branch, so that
  the next addition fails to compile.
- `sync-engine.service.ts`: `stockWrites`, if it changes stock. Also `libs/domain/business-rules/stock.ts`
  for the pending effect.
- `libs/shared/utilities/labels.ts`: name shown on the synchronization page.
- `sync-api.service.ts`: how it is sent. The backend's `sync/push` records nothing, so use the ordinary endpoints, and
  make every step safe to repeat: look for what an interrupted attempt left before creating anything.
- `docs/api-contract.md`: type, payload and possible refusals.

Then write the feature service like `libs/features/inventory/inventory.service.ts`: check input, build the record
with `syncStatus: 'PENDING'`, call `queue.enqueue(operation, write)`. Register its route with `offlineCapable`.

## Add or change a local store

- Add it to `LocalSchema` **and** `STORE_NAMES` in `libs/domain/interfaces/local-storage.ts`.
- IndexedDB: increase `DATABASE_VERSION` in `indexed-db.database.ts`. Otherwise existing browsers never create the
  store, while a fresh browser and the tests work.
- SQLite: tables are created with `CREATE TABLE IF NOT EXISTS`, so a new store needs no version change.
- Changing the shape of a stored record: devices hold old records, and unsent operations hold old payloads. Make new
  fields optional or convert on read. Never clear a store to migrate; it may contain unsent sales.

## Tests required

- `sync-engine.spec.ts`: applied, lost answer then `DUPLICATE`, conflict then retry and discard.
- `local-database.spec.ts`: for a new store or upgrade.
- `e2e/offline.spec.ts`: work offline, restart, reconnect, applied exactly once.

`MemoryDatabase.failure` in `@cave/testing` simulates a full disk. SQLite, secure storage and camera scanning cannot
be tested on this computer; say so instead of reporting them as verified.
