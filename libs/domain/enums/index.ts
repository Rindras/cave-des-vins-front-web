export const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'CARD', 'BANK_TRANSFER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type SyncStatus = 'PENDING' | 'PROCESSING' | 'SYNCED' | 'FAILED' | 'CONFLICT';
export type StockStatus = 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type SaleStatus = 'COMPLETED' | 'CANCELLED';
export type InventoryStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'VALIDATED';
export type PurchaseOrderStatus = 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
export type ExpenseStatus = 'UNPAID' | 'PAID' | 'OVERDUE';
export type SalaryPaymentStatus = 'PENDING' | 'PAID';
export type CashSessionStatus = 'OPEN' | 'CLOSED';
export type DistributionStatus = 'DRAFT' | 'APPROVED' | 'PAID';
/** Kept distinct on purpose: these flows must never be merged into one expense category. */
export type ManagerRemunerationType = 'MANAGER_SALARY' | 'PERSONAL_WITHDRAWAL';
export type OperationType = 'SALE_CREATE' | 'INVENTORY_SUBMIT';
