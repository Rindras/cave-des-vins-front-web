import { Injectable, inject } from '@angular/core';
import { API_PATHS, SessionStore } from '@cave/core';
import {
  type DateRange,
  type Expense,
  type FinancialRecords,
  PERMISSIONS,
  type Permission,
  type Sale,
  type SalaryPayment,
  type Identifiable,
} from '@cave/domain';
import { type Observable, forkJoin, map, of } from 'rxjs';
import { ResourceApiService } from './resource-api.service';

/** Records behind a financial period, and whether the user could read all of them. */
export interface PeriodRecords extends FinancialRecords {
  readonly complete: boolean;
}

/** Loads what indicators and reports are calculated from. */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly api = inject(ResourceApiService);
  private readonly session = inject(SessionStore);

  records(range: DateRange): Observable<PeriodRecords> {
    const { saleCreate, expenseView, payrollManage } = PERMISSIONS;
    const complete = [saleCreate, expenseView, payrollManage].every((code) => this.session.can(code));
    return forkJoin({
      sales: this.sales(range),
      expenses: this.permitted<Expense>(expenseView, API_PATHS.expenses, range),
      // Salaries are dated by their period, but counted when they are paid.
      salaryPayments: this.permitted<SalaryPayment>(payrollManage, API_PATHS.salaryPayments),
    }).pipe(map((records) => ({ ...records, complete })));
  }

  sales(range: DateRange): Observable<readonly Sale[]> {
    return this.permitted<Sale>(PERMISSIONS.saleCreate, API_PATHS.sales, range);
  }

  private permitted<T extends Identifiable>(
    permission: Permission,
    path: string,
    range?: DateRange,
  ): Observable<readonly T[]> {
    return this.session.can(permission) ? this.api.all<T>(path, range) : of([]);
  }
}
