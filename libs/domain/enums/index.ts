export const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'BANK_CARD', 'BANK_TRANSFER', 'OTHER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type SyncStatus = 'PENDING' | 'PROCESSING' | 'SYNCED' | 'FAILED' | 'CONFLICT';
export type StockStatus = 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type SaleStatus = 'COMPLETED' | 'CANCELLED' | 'PENDING_SYNC';
/** IN_PROGRESS is counted on this device; SUBMITTED waits on the server for its validation. */
export type InventoryStatus = 'DRAFT' | 'IN_PROGRESS' | 'SUBMITTED' | 'VALIDATED' | 'CANCELLED';
export const PURCHASE_ORDER_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];
export const EXPENSE_STATUSES = ['PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];
export type SalaryPaymentStatus = 'PENDING' | 'PAID' | 'CANCELLED';
export type CashSessionStatus = 'OPEN' | 'CLOSED';
export type DistributionStatus = 'DRAFT' | 'APPROVED' | 'PAID' | 'CANCELLED';
export type OperationType =
  'SALE_CREATE' | 'INVENTORY_SUBMIT' | 'EXPENSE_CREATE' | 'EXPENSE_PAY' | 'PURCHASE_RECEIVE';
