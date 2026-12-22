/** The backend writes in English only, so its refusals are worded here, by code. */
export const SERVER_MESSAGES: Readonly<Record<string, string>> = {
  ACCESS_DENIED: $localize`You are not allowed to do this. Contact a manager if you need access.`,
  ALREADY_CANCELLED: $localize`This sale is already cancelled.`,
  BARCODE_TAKEN: $localize`This barcode is already used by another product.`,
  DUPLICATE_PAYMENT: $localize`A salary payment already exists for this employee and this period.`,
  EMAIL_TAKEN: $localize`This email address is already used.`,
  EXCESS_QUANTITY: $localize`More was received than was ordered.`,
  INACTIVE_PRODUCT: $localize`This product is no longer for sale.`,
  INSUFFICIENT_STOCK: $localize`There is not enough stock.`,
  INVALID_CREDENTIALS: $localize`Wrong username or password.`,
  INVALID_STATUS: $localize`This is no longer possible in the current state. Refresh the page.`,
  SESSION_ALREADY_CLOSED: $localize`This cash session is already closed.`,
  SESSION_ALREADY_OPEN: $localize`This cash register already has an open session.`,
  SKU_TAKEN: $localize`This SKU is already used.`,
  USERNAME_TAKEN: $localize`This username is already used.`,
  USER_DEACTIVATED: $localize`This account is deactivated.`,
};
