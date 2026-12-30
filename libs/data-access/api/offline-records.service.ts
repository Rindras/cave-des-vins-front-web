import type { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  API_PATHS,
  AppError,
  Clock,
  LocalDatabase,
  NetworkMonitor,
  SessionStore,
  silentContext,
  toAppError,
} from '@cave/core';
import {
  type ExpenseDraft,
  type ExpensePaymentDraft,
  PERMISSIONS,
  type PaymentMethod,
  type PendingOperation,
  type Permission,
  type PurchaseOrderItem,
  type ReceptionDraft,
  type UtcTimestamp,
  daysBetween,
} from '@cave/domain';
import { type Observable, catchError, defer, firstValueFrom, from, map, tap, throwError } from 'rxjs';
import { OperationQueueService, PROVISIONAL_PREFIX } from '../synchronization/operation-queue.service';
import { ApiClient, type ApiPage, type ApiRow } from './api-client.service';
import { isLocalId, referenceIn, withReference } from './expense-reference';

type Fields = Readonly<Record<string, unknown>>;
interface RowsOptions {
  readonly until?: (row: ApiRow) => boolean;
  readonly context?: HttpContext;
}

interface Snapshot {
  readonly rows: readonly ApiRow[];
  readonly savedAt: UtcTimestamp;
}

/** Lists that can be read without the server, for whoever may read them. */
const LISTS: ReadonlyMap<string, Permission> = new Map<string, Permission>([
  [API_PATHS.expenses, PERMISSIONS.expenseView],
  [API_PATHS.expenseCategories, PERMISSIONS.expenseView],
  [API_PATHS.recurringExpenses, PERMISSIONS.expenseView],
  [API_PATHS.purchases, PERMISSIONS.productView],
  // Names shown on the orders.
  [API_PATHS.suppliers, PERMISSIONS.productView],
]);
const PAYMENT = new RegExp(`^${API_PATHS.expenses}/([\\da-f-]+)/pay$`);
const MAX_AGE_MS = 300_000;
const DAY_MS = 86_400_000;

/**
 * Stands between the resources and the API client: the server while it answers, otherwise the copy
 * kept on this device with the work that waits to be sent. Other lists go straight to the server.
 */
@Injectable({ providedIn: 'root' })
export class OfflineRecords {
  private readonly client = inject(ApiClient);
  private readonly queue = inject(OperationQueueService);
  private readonly metadata = inject(LocalDatabase).repository('metadata');
  private readonly network = inject(NetworkMonitor);
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);
  private stale = false;

  page(path: string, page: number, size: number): Observable<ApiPage<ApiRow>> {
    return this.read(
      path,
      () => this.client.page<ApiRow>(path, page, size),
      (rows) => ({ content: rows, totalElements: rows.length, last: true, complete: true }),
    );
  }

  rows(path: string, options: RowsOptions = {}): Observable<readonly ApiRow[]> {
    return this.read(
      path,
      () => this.client.rows<ApiRow>(path, options),
      (rows) => rows,
    );
  }

  record(list: string, id: string): Observable<ApiRow> {
    const local = isLocalId(id);
    return this.read(
      list,
      () => (local ? this.sentExpense(id) : this.client.get<ApiRow>(`${list}/${id}`)),
      (rows) => {
        const row = rows.find((candidate) => isRecord(candidate, id));
        if (!row) {
          throw new AppError('not-found', $localize`This record is not on this device yet.`);
        }
        return row;
      },
    );
  }

  /** New expenses and payments are kept when the server cannot be reached; other changes need it. */
  send<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, body: Fields): Observable<T> {
    if (method === 'POST' && path === API_PATHS.expenses) {
      return this.create(body);
    }
    const [, paid] = (method === 'POST' && PAYMENT.exec(path)) || [];
    if (paid) {
      return this.pay(paid, body);
    }
    return this.requireServer(path, () => this.client.send<T>(method, path, body)).pipe(
      tap((row) => void this.remember(path, row)),
    );
  }

  /** Refuses at once, instead of reporting a lost connection that leaves a doubt. */
  requireServer<T>(path: string, request: () => Observable<T>): Observable<T> {
    return defer(() => {
      const [list] = path.split('/');
      if (LISTS.has(list) && (this.disconnected() || path.split('/').some(isLocalId))) {
        throw new AppError(
          'validation',
          $localize`This cannot be done without the server. Try again once the connection is back and everything is synchronized.`,
        );
      }
      return request();
    });
  }

  /** The next synchronization reads the lists again. */
  invalidate(): void {
    this.stale = true;
  }

  /** Copies the lists to this device. A failure keeps the previous copy, and is tried again later. */
  async refresh(): Promise<void> {
    const lists = [...LISTS].filter(([, permission]) => this.session.can(permission)).map(([path]) => path);
    if (lists.length === 0 || !(await this.outdated(lists))) {
      return;
    }
    this.stale = false;
    try {
      for (const path of lists) {
        await this.save(
          path,
          await firstValueFrom(this.client.rows<ApiRow>(path, { context: silentContext() })),
        );
      }
    } catch {
      this.stale = true;
    }
  }

  private async outdated(lists: readonly string[]): Promise<boolean> {
    if (this.stale) {
      return true;
    }
    const snapshots = await Promise.all(lists.map((path) => this.snapshot(path)));
    return snapshots.some((copy) => !copy || Date.now() - Date.parse(copy.savedAt) > MAX_AGE_MS);
  }

  disconnected(): boolean {
    return !this.network.online() || this.session.mode() === 'offline';
  }

  private read<T>(
    path: string,
    remote: () => Observable<T>,
    local: (rows: readonly ApiRow[]) => T,
  ): Observable<T> {
    if (!LISTS.has(path)) {
      return remote();
    }
    const kept = () => from(this.local(path)).pipe(map(local));
    return defer(() =>
      this.disconnected()
        ? kept()
        : remote().pipe(
            catchError((error: unknown) =>
              toAppError(error).kind === 'network' ? kept() : throwError(() => error),
            ),
          ),
    );
  }

  private async local(path: string): Promise<readonly ApiRow[]> {
    const snapshot = await this.snapshot(path);
    if (!snapshot) {
      throw new AppError(
        'network',
        $localize`This list is not on this device yet. Sign in once with a connection to see it offline.`,
      );
    }
    switch (path) {
      case API_PATHS.expenses:
        return withPendingExpenses(snapshot.rows, this.queue.operations());
      case API_PATHS.purchases:
        return withPendingReceptions(snapshot.rows, this.queue.operations());
      default:
        return snapshot.rows;
    }
  }

  private create<T>(body: Fields): Observable<T> {
    const id = this.clock.uuid();
    const draft = { ...body, id, createdAt: this.clock.now() } as unknown as ExpenseDraft;
    const enqueue = async () => {
      await this.queue.enqueue({
        operationType: 'EXPENSE_CREATE',
        entityType: 'EXPENSE',
        entityId: id,
        payload: draft,
      });
      return { id } as T;
    };
    return this.sendOrKeep(
      () =>
        this.client.send<T>('POST', API_PATHS.expenses, { ...body, notes: withReference(body['notes'], id) }),
      enqueue,
    );
  }

  private pay<T>(id: string, body: Fields): Observable<T> {
    // Exact to the second: it tells this payment from another one when an answer is lost.
    const paymentDate = this.instantOn(body['paymentDate']);
    const enqueue = async (error?: unknown) => {
      const rows = await this.local(API_PATHS.expenses).catch((missing: unknown) => {
        throw toAppError(error ?? missing);
      });
      const expense = rows.find((row) => isRecord(row, id));
      if (!expense) {
        throw toAppError(
          error ?? new AppError('not-found', $localize`This record is not on this device yet.`),
        );
      }
      const remaining = Math.round(Number(expense['remainingAmount']));
      const asked = body['amount'];
      const amount = typeof asked === 'number' ? Math.min(asked, remaining) : remaining;
      const payload: ExpensePaymentDraft = {
        expenseId: id,
        description: String(expense['description']),
        expenseDate: String(expense['expenseDate']),
        paidBefore: Math.round(Number(expense['paidAmount'])),
        amount,
        full: amount === remaining,
        paymentMethod: body['paymentMethod'] as PaymentMethod,
        paymentDate,
      };
      await this.queue.enqueue({
        operationType: 'EXPENSE_PAY',
        entityType: 'EXPENSE',
        entityId: id,
        payload,
      });
      return { id } as T;
    };
    if (isLocalId(id)) {
      return from(enqueue());
    }
    const path = `${API_PATHS.expenses}/${id}/pay`;
    return this.sendOrKeep(() => this.client.send<T>('POST', path, { ...body, paymentDate }), enqueue);
  }

  /** A lost answer is kept too: before sending again, the queue looks for what was recorded. */
  private sendOrKeep<T>(request: () => Observable<T>, keep: (error?: unknown) => Promise<T>): Observable<T> {
    return defer(() =>
      this.disconnected()
        ? keep()
        : request().pipe(
            tap((row) => void this.remember(API_PATHS.expenses, row)),
            catchError((error: unknown) =>
              toAppError(error).kind === 'network' ? keep(error) : throwError(() => error),
            ),
          ),
    );
  }

  private instantOn(day: unknown): UtcTimestamp {
    const days = typeof day === 'string' && day ? daysBetween(day, this.clock.today()) : 0;
    const time = Date.parse(this.clock.now()) - days * DAY_MS;
    return new Date(Math.floor(time / 1000) * 1000).toISOString();
  }

  /** Once sent, an expense opened with its local identifier is found by its reference. */
  private sentExpense(id: string): Observable<ApiRow> {
    return this.client
      .rows<ApiRow>(API_PATHS.expenses, { until: ({ notes }) => referenceIn(notes) === id })
      .pipe(
        map((rows) => {
          const row = withPendingExpenses(rows, this.queue.operations()).find((each) => isRecord(each, id));
          if (!row) {
            throw new AppError('not-found', $localize`This record no longer exists.`);
          }
          return row;
        }),
      );
  }

  /** Keeps the copy right between two synchronizations. */
  private async remember(path: string, row: unknown): Promise<void> {
    const [list, , action] = path.split('/');
    if (!LISTS.has(list)) {
      return;
    }
    this.stale = true;
    const snapshot = await this.snapshot(list);
    const { id } = (row ?? {}) as Partial<ApiRow>;
    if (snapshot && id && action !== 'occurrences') {
      const others = snapshot.rows.filter((other) => other.id !== id);
      await this.save(list, [row as ApiRow, ...others]);
    }
  }

  private async snapshot(path: string): Promise<Snapshot | undefined> {
    return (await this.metadata.getById(keyOf(path)))?.value as Snapshot | undefined;
  }

  private save(path: string, rows: readonly ApiRow[]): Promise<void> {
    const value: Snapshot = { rows, savedAt: this.clock.now() };
    return this.metadata.save({ id: keyOf(path), value });
  }
}

/** An expense made here can be asked for with its local identifier after it was sent. */
const isRecord = ({ id, notes }: ApiRow, wanted: string): boolean =>
  id === wanted || referenceIn(notes) === wanted;
const keyOf = (path: string): string => `records:${path}`;

/** Orders as they will be once this device's receptions are sent. */
export function withPendingReceptions(
  rows: readonly ApiRow[],
  operations: readonly PendingOperation[],
): readonly ApiRow[] {
  const orders = new Map(rows.map((row) => [row.id, row]));
  for (const { operationType, payload, status } of operations) {
    if (operationType !== 'PURCHASE_RECEIVE' || (status !== 'PENDING' && status !== 'PROCESSING')) {
      continue;
    }
    const { orderId, items: received } = payload as ReceptionDraft;
    const order = orders.get(orderId);
    const items = (order?.['items'] ?? []) as readonly PurchaseOrderItem[];
    const arrived = new Map(received.map((item) => [item.itemId, item]));
    const known = received.every(({ itemId, receivedBefore }) =>
      items.some(({ id, receivedQuantity }) => id === itemId && receivedQuantity === receivedBefore),
    );
    // Otherwise the copy already contains this reception, or the order has changed.
    if (order && known) {
      const updated = items.map((item) => ({
        ...item,
        receivedQuantity: item.receivedQuantity + (arrived.get(item.id)?.quantity ?? 0),
      }));
      const complete = updated.every((item) => item.receivedQuantity >= item.orderedQuantity);
      orders.set(orderId, {
        ...order,
        items: updated,
        status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
      });
    }
  }
  return [...orders.values()];
}

/** Expenses as they will be once this device's work is sent, most recent first like the backend. */
export function withPendingExpenses(
  rows: readonly ApiRow[],
  operations: readonly PendingOperation[],
): readonly ApiRow[] {
  const expenses = new Map(rows.map((row) => [row.id, row]));
  const sent = new Map(rows.map(({ id, notes }) => [referenceIn(notes), id]));
  for (const { operationType, payload, status } of operations) {
    if (operationType === 'EXPENSE_CREATE') {
      const draft = payload as ExpenseDraft;
      if (!sent.has(draft.id)) {
        expenses.set(draft.id, {
          ...draft,
          expenseNumber: `${PROVISIONAL_PREFIX}${draft.id.slice(0, 8).toUpperCase()}`,
          paidAmount: 0,
          remainingAmount: draft.amount,
          status: 'PENDING',
        });
      }
    } else if (operationType === 'EXPENSE_PAY' && (status === 'PENDING' || status === 'PROCESSING')) {
      const { expenseId, amount, full, paidBefore, paymentMethod, paymentDate } =
        payload as ExpensePaymentDraft;
      const expense = expenses.get(sent.get(expenseId) ?? expenseId);
      if (expense && Math.round(Number(expense['paidAmount'])) === paidBefore) {
        expenses.set(expense.id, {
          ...expense,
          paidAmount: paidBefore + amount,
          remainingAmount: full ? 0 : Number(expense['remainingAmount']) - amount,
          status: full ? 'PAID' : 'PARTIALLY_PAID',
          paymentMethod,
          paymentDate,
        });
      }
    }
  }
  return [...expenses.values()].sort((a, b) =>
    String(b['expenseDate']).localeCompare(String(a['expenseDate'])),
  );
}
