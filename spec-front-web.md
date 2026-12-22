# LA CAVE DES VINS

## Frontend Technical Specification

**Document type:** Software Technical Specification  
**Component:** Frontend  
**Application:** Web, Android and iOS  
**Frontend Framework:** Angular  
**Mobile Framework:** Ionic + Angular + Capacitor  
**UI Framework:** Angular Material (Web) + Ionic Components (Mobile)  
**State Management:** Angular Signals + RxJS  
**Local Database:** IndexedDB (Web) / SQLite (Mobile)  
**Backend:** Java 21+ / Spring Boot  
**API:** REST / JSON  
**Database:** MySQL  
**Document Status:** Initial Technical Specification

---

# 1. Project Overview

## 1.1. Purpose

The frontend is responsible for providing a user-friendly interface for managing the daily operations of La Cave des Vins.

The application will be available on three platforms:

- Web application for desktop and tablet browsers.
- Android application.
- iOS application.

All platforms will communicate with the same Spring Boot backend.

The frontend must support offline operations, allowing users to continue working without Internet connectivity.

When connectivity is restored, locally stored operations must be synchronized automatically with the backend.

## 1.2. Main objectives

The frontend must:

1. Provide an intuitive interface for employees and managers.
2. Support product and category management.
3. Provide a fast point-of-sale interface.
4. Manage inventory and stock movements.
5. Support offline sales and inventory operations.
6. Provide employee and user management.
7. Manage expenses and recurring charges.
8. Manage employee and manager salaries.
9. Provide financial and business dashboards.
10. Track synchronization status.
11. Provide access to business audit history.
12. Offer consistent functionality across Web, Android and iOS.

## 1.3. User profiles

The application will support the following profiles.

### Administrator

Responsible for technical and administrative configuration.

Main permissions:

- Manage users.
- Manage roles and permissions.
- Configure application settings.
- Access audit logs.
- Manage all business modules.

### Manager

Responsible for managing the business.

Main permissions:

- Access business dashboards.
- Manage products and prices.
- Manage sales and stock.
- Manage employees.
- Manage expenses.
- Manage salaries.
- Manage cash registers.
- Manage financial reports.
- Manage partner contributions and profit distributions.

### Cashier / Employee

Responsible for daily shop operations.

Main permissions:

- Access the point of sale.
- Register sales.
- Consult authorized product information.
- Consult available stock.
- Perform authorized inventory operations.
- Consult personal account information.

Permissions must be configurable through the backend RBAC system.

The frontend must never be considered the authority for access control. All permissions must also be validated by the backend.

---

# 2. Technology Stack

## 2.1. Core technologies

| Component               | Technology                 |
| ----------------------- | -------------------------- |
| Framework               | Angular                    |
| Language                | TypeScript                 |
| Mobile UI               | Ionic                      |
| Native integration      | Capacitor                  |
| Web UI                  | Angular Material           |
| Styling                 | SCSS                       |
| State management        | Angular Signals            |
| Asynchronous operations | RxJS                       |
| Local Web storage       | IndexedDB                  |
| Local Mobile storage    | SQLite                     |
| API communication       | Angular HttpClient         |
| Form management         | Angular Reactive Forms     |
| Data visualization      | Chart.js or Apache ECharts |
| Internationalization    | Angular i18n               |
| Unit testing            | Vitest or Jasmine/Karma    |
| E2E testing             | Playwright                 |
| Mobile E2E              | Appium                     |
| Build                   | Angular CLI                |
| Package management      | npm                        |

Exact library versions must be aligned with the selected Angular release and its compatibility requirements.

## 2.2. Angular architecture

The application must use:

- Standalone components.
- Lazy-loaded feature routes.
- Dependency injection.
- Angular Signals for local and shared reactive state.
- RxJS for asynchronous streams and API interactions.
- Reactive Forms for data entry.
- Functional route guards and HTTP interceptors.
- Typed API models.

Avoid placing business logic directly inside components.

Components should primarily be responsible for:

- Rendering information.
- Receiving user interactions.
- Calling application services.
- Displaying validation errors.
- Managing local presentation state.

Business rules and data access must be handled by dedicated services and repositories.

---

# 3. Application Architecture

## 3.1. High-level architecture

```text
+----------------------------------------------------------+
|                    FRONTEND APPLICATION                   |
+----------------------------------------------------------+
|                                                          |
|  WEB APPLICATION         ANDROID / IOS APPLICATION       |
|  Angular                 Ionic + Angular + Capacitor      |
|                                                          |
+-------------------------------+--------------------------+
                                |
                         Shared Angular Core
                                |
+----------------------------------------------------------+
|                    PRESENTATION LAYER                    |
|                                                          |
|  Pages / Components / Layouts / Forms / UI Components    |
+----------------------------------------------------------+
                                |
+----------------------------------------------------------+
|                     APPLICATION LAYER                    |
|                                                          |
|  Services / State / Facades / Use Cases                  |
+----------------------------------------------------------+
                                |
+----------------------------------------------------------+
|                       DOMAIN LAYER                       |
|                                                          |
|  Models / Business Rules / Interfaces                    |
+----------------------------------------------------------+
                                |
+----------------------------------------------------------+
|                     INFRASTRUCTURE LAYER                 |
|                                                          |
|  API Repositories / Local Repositories / Sync Engine     |
|  Authentication / Storage / Network Monitoring           |
+----------------------------------------------------------+
                                |
               +----------------+----------------+
               |                                 |
         Spring Boot API                   Local Database
               |                                 |
             MySQL                    IndexedDB / SQLite
```

## 3.2. Layer responsibilities

### Presentation layer

Contains:

- Pages.
- UI components.
- Layouts.
- Dialogs.
- Forms.
- Tables.
- Charts.

### Application layer

Contains:

- Application services.
- Facades.
- State management.
- Use-case orchestration.
- Permission checks for UI presentation.

### Domain layer

Contains:

- Business entities.
- Type definitions.
- Enumerations.
- Business validation rules.
- Repository interfaces.

### Infrastructure layer

Contains:

- HTTP repositories.
- Local database repositories.
- Synchronization services.
- Authentication persistence.
- File storage.
- Network monitoring.

The domain layer must not depend on Angular Material, Ionic or other UI libraries.

---

# 4. Project Structure

The project should use a monorepo structure to share code between Web and Mobile.

Recommended structure:

```text
cave-des-vins-frontend/
│
├── apps/
│   │
│   ├── web/
│   │   ├── src/
│   │   ├── public/
│   │   └── project.json
│   │
│   └── mobile/
│       ├── src/
│       ├── android/
│       ├── ios/
│       └── project.json
│
├── libs/
│   │
│   ├── core/
│   │   ├── auth/
│   │   ├── security/
│   │   ├── configuration/
│   │   └── network/
│   │
│   ├── domain/
│   │   ├── models/
│   │   ├── enums/
│   │   ├── interfaces/
│   │   └── business-rules/
│   │
│   ├── data-access/
│   │   ├── api/
│   │   ├── repositories/
│   │   ├── local-database/
│   │   └── synchronization/
│   │
│   ├── state/
│   │   ├── products/
│   │   ├── sales/
│   │   ├── stock/
│   │   ├── finance/
│   │   └── users/
│   │
│   ├── shared/
│   │   ├── components/
│   │   ├── directives/
│   │   ├── pipes/
│   │   ├── validators/
│   │   └── utilities/
│   │
│   └── features/
│       ├── dashboard/
│       ├── products/
│       ├── categories/
│       ├── sales/
│       ├── stock/
│       ├── inventory/
│       ├── suppliers/
│       ├── purchases/
│       ├── employees/
│       ├── expenses/
│       ├── payroll/
│       ├── cash-management/
│       ├── partnership/
│       ├── reports/
│       ├── audit/
│       └── settings/
│
├── angular.json
├── package.json
├── tsconfig.json
└── README.md
```

Nx can be used to manage the monorepo, enforce dependency boundaries and build applications independently.

The Web and Mobile applications should share:

- Domain models.
- Business logic.
- Application services.
- API clients.
- State management.
- Validation rules.
- Synchronization engine.
- Most feature components.

Platform-specific implementations should be isolated behind interfaces.

---

# 5. Navigation and Application Layout

## 5.1. Web application layout

The desktop interface should contain:

### Sidebar

Main navigation:

1. Dashboard
2. Sales
3. Products
4. Categories
5. Stock
6. Inventory
7. Suppliers
8. Purchases
9. Employees
10. Finance
11. Payroll
12. Cash Management
13. Partnership
14. Reports
15. Audit Logs
16. Users
17. Settings

Menu items must be displayed according to user permissions.

### Header

The header must contain:

- Application logo.
- Current page title.
- Global search.
- Notification indicator.
- Network status.
- Synchronization status.
- Current user information.
- User menu.
- Logout action.

### Main content

The main content area must support:

- Tables.
- Forms.
- Dashboard cards.
- Charts.
- Detail pages.
- Dialogs.
- Responsive layouts.

## 5.2. Mobile application layout

Mobile navigation should use a bottom tab bar for the most frequently used features.

Recommended tabs:

1. Home
2. Sales
3. Products
4. Stock
5. More

The More section should contain:

- Inventory.
- Expenses.
- Employees.
- Payroll.
- Reports.
- Settings.

The exact menu must depend on the user's permissions.

On mobile:

- Forms must be optimized for touch.
- Tables should be replaced by cards or compact lists where appropriate.
- Primary actions should be easy to access.
- Important information should remain readable on small screens.

---

# 6. Authentication and User Management

## 6.1. Login page

The login screen must provide:

- Username or email.
- Password.
- Show/hide password.
- Remember device option.
- Login button.
- Error messages.
- Offline availability indication.

Authentication is performed through the Spring Boot API.

## 6.2. Authentication flow

1. User enters credentials.
2. Frontend sends an authentication request.
3. Backend validates credentials.
4. Backend returns access and refresh credentials.
5. Frontend stores credentials securely according to platform.
6. User profile and permissions are loaded.
7. Application redirects to the appropriate dashboard.

Web refresh tokens should use secure HttpOnly cookies where supported.

Mobile credentials must use platform-secure storage.

## 6.3. Offline authentication

The application must support previously authenticated users in offline mode.

Requirements:

- Previously authorized devices can start an offline session.
- Offline access must be restricted to cached and permitted functionality.
- Offline credentials must be protected.
- The application must enforce an offline session expiration policy.
- Newly created accounts cannot be authenticated offline before their credentials have been provisioned.
- Revoked users and devices must be rejected when reconnecting.

The frontend must not allow a locally modified user ID to establish another user's identity.

## 6.4. User management screens

Pages:

- User list.
- User details.
- Create user.
- Edit user.
- Assign roles.
- Activate/deactivate user.
- Device management.

User forms must validate:

- Username.
- Email.
- Password.
- Roles.
- Account status.

---

# 7. Dashboard Module

## 7.1. Purpose

The dashboard provides an overview of the business.

The information displayed must depend on the user's permissions.

## 7.2. Manager dashboard

The manager dashboard should display:

### Commercial indicators

- Today's revenue.
- Monthly revenue.
- Number of sales.
- Average sale amount.
- Best-selling products.

### Inventory indicators

- Total products.
- Low-stock products.
- Out-of-stock products.
- Stock valuation.
- Recent stock movements.

### Financial indicators

- Gross margin.
- Cost of goods sold.
- Operating expenses.
- Employee salaries.
- Manager remuneration.
- Estimated operating result.
- Cash balance.
- Unpaid expenses.

### Charts

- Sales evolution.
- Expenses by category.
- Revenue versus expenses.
- Sales by payment method.
- Best-selling products.

## 7.3. Cashier dashboard

The cashier dashboard should focus on daily operations:

- Start a sale.
- Recent sales.
- Available products.
- Low-stock alerts if authorized.
- Current synchronization status.

## 7.4. Dashboard filters

All financial and commercial dashboard indicators must support:

- Today.
- This week.
- This month.
- This year.
- Custom date range.

The frontend must retrieve aggregated results from the backend rather than downloading all transactions and calculating reports locally.

---

# 8. Product Management Module

## 8.1. Product list

Display:

- Product image.
- SKU.
- Barcode.
- Product name.
- Category.
- Purchase price.
- Selling price.
- Available stock.
- Minimum stock.
- Status.

Features:

- Search.
- Filtering.
- Sorting.
- Pagination.
- Create product.
- Edit product.
- View details.
- Activate/deactivate product.

## 8.2. Product form

Fields:

- Name.
- SKU.
- Barcode.
- Description.
- Category.
- Purchase price.
- Selling price.
- Unit.
- Minimum stock.
- Product image.

Validation:

- Name required.
- SKU required and unique.
- Prices cannot be negative.
- Category required.
- Minimum stock cannot be negative.

## 8.3. Product details

Display:

- General information.
- Current stock.
- Price history.
- Stock movement history.
- Sales history.
- Product image.

## 8.4. Barcode scanning

Mobile applications must support camera-based barcode scanning.

Workflow:

1. Open barcode scanner.
2. Scan product barcode.
3. Search local product database.
4. Display matching product.
5. Allow product selection.

Scanning must work offline using the locally synchronized product catalogue.

---

# 9. Sales and Point of Sale Module

## 9.1. Purpose

The POS interface must allow the cashier to register sales quickly and reliably.

It is one of the most important interfaces in the application.

## 9.2. POS screen

The interface should contain:

### Product search

- Search by name.
- Search by SKU.
- Search by barcode.
- Scan barcode on mobile.
- Browse categories.

### Product selection

Display:

- Product name.
- Selling price.
- Available local stock.
- Product image.
- Add-to-cart action.

### Shopping cart

Display:

- Product.
- Quantity.
- Unit price.
- Discount.
- Subtotal.
- Total amount.

Actions:

- Increase quantity.
- Decrease quantity.
- Remove product.
- Clear cart.

### Checkout

Fields:

- Payment method.
- Amount received.
- Amount remaining.
- Change to return where applicable.

Actions:

- Confirm sale.
- Cancel checkout.
- Generate receipt.

## 9.3. Sale workflow

1. User opens POS.
2. Product catalogue is loaded from local storage.
3. User selects products.
4. Quantities are entered.
5. Frontend calculates a provisional total.
6. User selects payment method.
7. User confirms the sale.
8. Frontend creates a unique operation UUID.
9. Sale is persisted locally.
10. Local stock projection is updated.
11. Operation is queued for synchronization.
12. If online, synchronization is triggered.
13. Backend validates and confirms the sale.
14. Frontend updates synchronization status.

The frontend must not consider a sale centrally confirmed until the backend acknowledges it.

However, the user must receive immediate confirmation that an offline sale was successfully saved locally.

## 9.4. Sale history

Display:

- Sale number.
- Date.
- Cashier.
- Total.
- Payment method.
- Synchronization status.
- Sale status.

Filters:

- Date.
- Employee.
- Payment method.
- Status.

## 9.5. Sale details

Display:

- Sale information.
- Product details.
- Quantities.
- Prices.
- Discounts.
- Payments.
- Receipt.
- Audit history.

Cancellation must require:

- Appropriate permission.
- Cancellation reason.
- Backend confirmation.

---

# 10. Stock Management Module

## 10.1. Stock overview

Display:

- Product.
- Current quantity.
- Minimum quantity.
- Stock status.
- Last movement.

Stock statuses:

- AVAILABLE
- LOW_STOCK
- OUT_OF_STOCK

## 10.2. Stock movement history

Display:

- Product.
- Movement type.
- Quantity.
- Previous stock.
- New stock.
- Date.
- User.
- Reference.

## 10.3. Manual adjustment

Authorized users can:

- Increase stock.
- Decrease stock.
- Record damaged products.
- Record corrections.

Every adjustment must require a reason.

The backend remains responsible for validating and recording the movement.

---

# 11. Inventory Module

## 11.1. Inventory list

Display:

- Inventory number.
- Creation date.
- Created by.
- Status.
- Number of products counted.

## 11.2. Inventory creation

Workflow:

1. Create inventory session.
2. Load product catalogue.
3. Load theoretical stock quantities.
4. Enter physical quantities.
5. Save progress locally.
6. Calculate discrepancies.
7. Review differences.
8. Submit for validation.

## 11.3. Inventory interface

Each product row must display:

- Product name.
- SKU.
- Theoretical quantity.
- Physical quantity.
- Difference.

Users should be able to:

- Search products.
- Filter products.
- Scan barcodes.
- Enter counted quantities.
- Save progress.
- Resume an incomplete inventory.

## 11.4. Inventory validation

Before validation, display a summary:

- Total products.
- Products without discrepancy.
- Products with shortage.
- Products with surplus.
- Total adjustment quantity.

Only authorized users can validate an inventory.

Validation must be confirmed by the backend.

---

# 12. Supplier and Purchasing Module

## 12.1. Supplier management

Screens:

- Supplier list.
- Supplier details.
- Create supplier.
- Edit supplier.

Supplier information:

- Name.
- Contact person.
- Phone.
- Email.
- Address.
- Notes.
- Status.

## 12.2. Purchase orders

Screens:

- Purchase order list.
- Create purchase order.
- Purchase order details.
- Receive merchandise.

Purchase order form:

- Supplier.
- Order date.
- Expected delivery date.
- Products.
- Quantities.
- Unit purchase prices.

## 12.3. Reception

The reception interface must allow users to record actual received quantities.

It must support partial deliveries.

After successful backend validation:

- Purchase order status is updated.
- Stock movements are generated.
- Stock information is refreshed.

---

# 13. Employee Management Module

## 13.1. Employee list

Display:

- Full name.
- Phone.
- Position or employment information.
- Hiring date.
- Status.

## 13.2. Employee form

Fields:

- First name.
- Last name.
- Phone.
- Email.
- Address.
- Hire date.
- Employment status.
- Notes.

## 13.3. Employee details

Tabs:

- Personal information.
- Employment information.
- Salary history.
- Payment history.
- Application account, if available.

Access to salary information must be restricted.

---

# 14. Financial Management Module

## 14.1. Purpose

The Finance module allows the manager to track all business expenses and evaluate financial performance.

It must be accessible only to authorized users.

## 14.2. Finance dashboard

Display:

- Monthly revenue.
- Cost of goods sold.
- Gross margin.
- Total expenses.
- Total payroll.
- Electricity expenses.
- Rent expenses.
- Other operating expenses.
- Estimated operating result.
- Cash balance.

## 14.3. Expense management

### Expense list

Columns:

- Expense number.
- Description.
- Category.
- Amount.
- Expense date.
- Due date.
- Payment status.

Filters:

- Date range.
- Category.
- Payment status.
- Expense type.

### Expense form

Fields:

- Description.
- Category.
- Amount.
- Expense date.
- Due date.
- Payment method.
- Recurrence.
- Notes.
- Attachment.

### Expense details

Display:

- General information.
- Payment history.
- Supporting documents.
- Audit history.

## 14.4. Expense categories

Default categories:

- Employee salaries.
- Manager salary.
- Electricity.
- Water.
- Internet.
- Rent.
- Transportation.
- Maintenance.
- Bank fees.
- Equipment.
- Other.

Categories must be configurable by authorized users.

## 14.5. Recurring expenses

The interface must allow managers to configure recurring expenses.

Examples:

- Electricity bill.
- Rent.
- Internet subscription.

Fields:

- Category.
- Description.
- Expected amount.
- Frequency.
- Start date.
- End date.
- Active status.

The frontend must display:

- Upcoming expenses.
- Generated expenses.
- Overdue expenses.

Actual expenses must remain editable before payment.

The backend is responsible for generating recurring expense records.

---

# 15. Payroll Module

## 15.1. Purpose

The payroll module tracks employee salaries and the manager's remuneration.

## 15.2. Payroll dashboard

Display:

- Total monthly payroll.
- Employee salary total.
- Manager remuneration.
- Pending salary payments.
- Completed salary payments.

## 15.3. Salary management

Screens:

- Employee salary list.
- Salary configuration.
- Salary history.
- Salary payment details.

Salary information:

- Employee.
- Base salary.
- Bonuses.
- Deductions.
- Net amount.
- Period.
- Payment status.

## 15.4. Manager remuneration

Manager remuneration must be managed separately from employee salaries.

The interface must distinguish:

- Manager salary.
- Personal withdrawals.
- Partner profit distributions.

These must not be merged into a single expense category.

## 15.5. Salary payment

Workflow:

1. Select employee.
2. Select payroll period.
3. Retrieve applicable salary.
4. Enter bonuses and deductions.
5. Calculate net salary.
6. Review payment.
7. Confirm payment.
8. Display payment receipt.

Salary payment must be validated by the backend.

---

# 16. Cash Management Module

## 16.1. Cash register overview

Display:

- Register name.
- Current balance.
- Register type.
- Status.

## 16.2. Cash session

Screens:

- Open cash session.
- Current session.
- Close cash session.
- Session history.

Opening:

- Opening balance.
- User.
- Date.

Closing:

- Expected balance.
- Actual balance.
- Difference.
- Closing notes.

## 16.3. Financial transactions

Display:

- Date.
- Type.
- Amount.
- Register.
- Reference.
- User.

Filters:

- Transaction type.
- Date range.
- Register.
- User.

---

# 17. Partnership and Profit Distribution Module

## 17.1. Purpose

Allows authorized users to manage business partners, capital contributions and profit distribution.

## 17.2. Partner management

Display:

- Partner name.
- Ownership percentage.
- Total contributions.
- Status.

## 17.3. Capital contributions

Form:

- Partner.
- Amount.
- Date.
- Contribution type.
- Payment method.
- Reference.

## 17.4. Profit distribution

The interface must display:

- Financial period.
- Net distributable profit.
- Reinvestment percentage.
- Distribution percentage.
- Reinvestment amount.
- Distribution amount.
- Amount per partner.

The initial configuration is:

- 25% reinvestment.
- 75% distribution.
- Partner ownership: 50% each.

These values must be configurable.

## 17.5. Distribution workflow

1. Select financial period.
2. Retrieve financial results.
3. Calculate distributable profit.
4. Calculate reinvestment.
5. Calculate partner shares.
6. Display the distribution preview.
7. Obtain approval.
8. Confirm payment.
9. Display historical distribution.

Once approved and paid, the distribution must be read-only.

---

# 18. Reports Module

## 18.1. Sales reports

Reports:

- Daily sales.
- Weekly sales.
- Monthly sales.
- Sales by product.
- Sales by category.
- Sales by cashier.
- Sales by payment method.

## 18.2. Stock reports

Reports:

- Current stock.
- Low-stock products.
- Stock movements.
- Inventory discrepancies.
- Stock valuation.

## 18.3. Financial reports

Reports:

- Revenue.
- Cost of goods sold.
- Gross margin.
- Expenses by category.
- Payroll.
- Manager remuneration.
- Operating result.
- Cash flow.
- Profit distribution.

## 18.4. Export

The frontend must support:

- PDF export.
- Excel export.
- CSV export where appropriate.

Exports must respect the current filters and user permissions.

For large reports, the backend should generate the export asynchronously.

---

# 19. Audit Module

## 19.1. Purpose

Provides visibility into important operations performed by users.

## 19.2. Audit list

Display:

- Date.
- User.
- Action.
- Entity type.
- Entity ID.
- Device.
- Synchronization status.

## 19.3. Filters

- Date range.
- User.
- Action.
- Entity type.
- Device.

## 19.4. Audit details

Display:

- User.
- Action.
- Client timestamp.
- Server timestamp.
- Previous values.
- New values.
- Operation UUID.
- Device information.

Audit information must be read-only.

The frontend must never expose a mechanism to modify or delete audit records.

---

# 20. Offline-First Architecture

## 20.1. General principles

The application must work without Internet connectivity.

The frontend must not depend on an active backend connection for every user interaction.

All critical offline operations must be stored locally before being considered successfully saved by the application.

## 20.2. Platform-specific storage

| Platform | Technology |
| -------- | ---------- |
| Web      | IndexedDB  |
| Android  | SQLite     |
| iOS      | SQLite     |

The frontend must define a common storage interface.

Example:

```typescript
export interface LocalRepository<T> {
  getById(id: string): Promise<T | null>;

  getAll(): Promise<T[]>;

  save(entity: T): Promise<void>;

  delete(id: string): Promise<void>;
}
```

Platform-specific implementations:

```text
IndexedDbRepository
SqliteRepository
```

Components and business services must not access IndexedDB or SQLite directly.

## 20.3. Local data management

The local database must store:

- Products.
- Categories.
- Cached stock information.
- Sales.
- Sale items.
- Inventory sessions.
- Inventory items.
- Pending operations.
- User and device information.
- Synchronization metadata.

Sensitive information must be protected according to platform security capabilities.

## 20.4. Offline operation queue

All operations requiring server synchronization must be stored in a local queue.

Example:

```typescript
export interface PendingOperation {
  id: string;
  operationUuid: string;

  operationType: string;

  entityType: string;
  entityId: string;

  payload: unknown;

  userId: string;
  deviceId: string;

  clientTimestamp: string;

  status: SyncStatus;

  retryCount: number;
  lastError?: string;
}
```

Statuses:

- PENDING
- PROCESSING
- SYNCED
- FAILED
- CONFLICT

## 20.5. Offline workflows

### Sale

1. User creates sale.
2. Frontend generates operation UUID.
3. Sale is saved locally.
4. Local stock projection is updated.
5. Operation enters pending queue.
6. User receives confirmation.
7. Synchronization starts when possible.

### Inventory

1. User creates inventory.
2. Local inventory session is created.
3. Quantities are entered.
4. Progress is automatically saved.
5. Inventory operation is queued.
6. Backend validates the final inventory.
7. Local status is updated after acknowledgment.

## 20.6. Synchronization service

Create a dedicated synchronization engine.

Responsibilities:

- Detect network connectivity.
- Detect application startup.
- Detect application foregrounding on mobile.
- Retrieve pending operations.
- Send operations to backend.
- Process acknowledgments.
- Retrieve server-side changes.
- Update local database.
- Retry temporary failures.
- Detect conflicts.
- Expose synchronization status.

Synchronization must not run concurrently for the same device unless operations are explicitly partitioned and ordered.

## 20.7. Synchronization sequence

```text
Application
    |
    | Network available
    v
Sync Service
    |
    | Read pending operations
    v
Local Database
    |
    | POST /sync/push
    v
Spring Boot API
    |
    | Validate operations
    | Persist transactions
    | Return acknowledgments
    v
Sync Service
    |
    | Mark successful operations
    v
Local Database
    |
    | GET /sync/pull
    v
Spring Boot API
    |
    | Return server changes
    v
Local Database
```

## 20.8. Synchronization interface

The application header must display a synchronization indicator.

Possible states:

- Online and synchronized.
- Online with pending operations.
- Synchronizing.
- Offline.
- Synchronization error.
- Conflict requiring attention.

The mobile application must also provide a dedicated synchronization details screen.

It should display:

- Last successful synchronization.
- Pending operation count.
- Failed operation count.
- Current synchronization status.
- Operation-level error details.
- Retry action.

## 20.9. Conflict handling

The frontend must handle backend conflict responses.

Examples:

- Product price modified by another user.
- Insufficient stock.
- Revoked device.
- User no longer authorized.
- Inventory conflict.

The application must:

- Display understandable error messages.
- Preserve unsynchronized user data.
- Avoid silently deleting failed operations.
- Allow retry when appropriate.
- Provide manager intervention where required.

---

# 21. State Management

## 21.1. General approach

Angular Signals should be used for reactive UI state.

RxJS should be used for:

- HTTP operations.
- Event streams.
- Network connectivity.
- Synchronization events.
- Asynchronous workflows.

The application should avoid introducing a complex global state-management framework unless the project grows enough to justify it.

## 21.2. State structure

Each feature should own its state.

Example:

```typescript
@Injectable()
export class ProductStore {
  private readonly _products = signal<Product[]>([]);

  private readonly _loading = signal(false);

  readonly products = this._products.asReadonly();

  readonly loading = this._loading.asReadonly();

  setProducts(products: Product[]): void {
    this._products.set(products);
  }

  setLoading(loading: boolean): void {
    this._loading.set(loading);
  }
}
```

Stores must not become repositories.

Repositories manage data access.

Stores manage application and presentation state.

## 21.3. State ownership

| Feature        | State                             |
| -------------- | --------------------------------- |
| Authentication | Current user and permissions      |
| Products       | Product catalogue                 |
| Sales          | Current cart and sales history    |
| Stock          | Stock information                 |
| Inventory      | Current inventory session         |
| Finance        | Expenses and financial indicators |
| Payroll        | Salary information                |
| Cash           | Cash registers and sessions       |
| Sync           | Pending operations and status     |

---

# 22. API Integration

## 22.1. API configuration

Base URL:

`/api/v1`

The API URL must be configurable through environment configuration.

## 22.2. HTTP client

Use Angular HttpClient.

All requests must go through dedicated repositories or API services.

Example:

```typescript
@Injectable({
  providedIn: 'root',
})
export class ProductApiService {
  private readonly http = inject(HttpClient);

  private readonly baseUrl = '/api/v1/products';

  getProducts(): Observable<Product[]> {
    return this.http.get<Product[]>(this.baseUrl);
  }

  getProduct(id: number): Observable<Product> {
    return this.http.get<Product>(`${this.baseUrl}/${id}`);
  }
}
```

## 22.3. HTTP interceptors

The application must implement:

### Authentication interceptor

- Attach access token.
- Handle unauthorized responses.
- Coordinate token refresh.
- Avoid refresh loops.

### Error interceptor

- Normalize API errors.
- Display appropriate messages.
- Handle network failures.

### Correlation interceptor

- Attach request correlation IDs where appropriate.

### Loading interceptor

- Manage global loading indicators selectively.

### Retry interceptor

- Retry only safe, transient operations.
- Never blindly retry non-idempotent business operations without an idempotency key.

## 22.4. Error handling

The application must distinguish:

- Validation errors.
- Authentication errors.
- Authorization errors.
- Business conflicts.
- Network failures.
- Server errors.
- Synchronization errors.

Error messages must be understandable to non-technical users.

---

# 23. UI and Design System

## 23.1. General visual direction

The application should have a modern, clean and professional retail-management interface.

The design should reflect the wine and beverage business without sacrificing usability.

Recommended visual direction:

- Burgundy or dark wine as primary brand color.
- Neutral backgrounds.
- White content surfaces.
- Clear typography.
- Consistent spacing.
- Subtle shadows.
- Readable data tables.
- Consistent status colors.

## 23.2. Design tokens

Define centralized design variables.

Example:

```scss
:root {
  --color-primary: #722f37;
  --color-primary-dark: #4a1f26;

  --color-success: #2e7d32;
  --color-warning: #ed8b00;
  --color-danger: #c62828;

  --color-background: #f7f7f8;
  --color-surface: #ffffff;

  --spacing-xs: 4px;
  --spacing-sm: 8px;
  --spacing-md: 16px;
  --spacing-lg: 24px;
  --spacing-xl: 32px;
}
```

The final palette should be configurable through a central theme system.

## 23.3. Shared UI components

The application should provide reusable components:

- AppSidebarComponent.
- AppHeaderComponent.
- MobileTabBarComponent.
- PageHeaderComponent.
- DataTableComponent.
- SearchInputComponent.
- FilterPanelComponent.
- ConfirmDialogComponent.
- StatusBadgeComponent.
- EmptyStateComponent.
- LoadingStateComponent.
- ErrorStateComponent.
- MoneyDisplayComponent.
- DateRangePickerComponent.
- FileUploadComponent.
- BarcodeScannerComponent.
- SyncStatusComponent.
- PaginationComponent.

## 23.4. Responsive design

The application must support:

- Desktop.
- Laptop.
- Tablet.
- Smartphone.

Breakpoints must be centralized.

Tables should adapt to mobile by using compact layouts or card-based presentation.

The POS interface must be optimized for touch interaction.

---

# 24. Forms and Validation

## 24.1. Form architecture

Use Angular Reactive Forms.

All forms must:

- Validate mandatory fields.
- Display field-level errors.
- Prevent duplicate submissions.
- Preserve user input when temporary network errors occur.
- Support keyboard navigation.
- Support touch interaction.

## 24.2. Money handling

Monetary values must be represented using a consistent decimal strategy.

The frontend must not rely on floating-point arithmetic for financial calculations.

Use a decimal library or integer minor units where the business precision allows it.

Display currency in Malagasy Ariary (MGA), with configurable formatting.

## 24.3. Date handling

Store timestamps in UTC.

Display dates using the configured business timezone.

Initial timezone:
`Africa/Antananarivo`

Business dates and timestamps must not be confused, especially when synchronizing offline operations.

---

# 25. Notifications

The application must support:

### Business notifications

- Low stock.
- Out-of-stock products.
- Pending expenses.
- Overdue expenses.
- Upcoming salary payments.
- Inventory discrepancies.

### Synchronization notifications

- Synchronization completed.
- Synchronization failed.
- Conflict detected.
- Device access revoked.

Notifications must be permission-aware.

Mobile push notifications may be added through Capacitor-compatible push services.

---

# 26. Security Requirements

The frontend must implement:

1. Secure token handling.
2. Session expiration.
3. Automatic logout when required.
4. Role-aware navigation.
5. Permission-aware actions.
6. Secure local storage.
7. Input validation.
8. File upload validation.
9. Protection against accidental duplicate submissions.
10. Secure offline data management.

Additional requirements:

- Do not store passwords in local databases.
- Do not expose JWT tokens in logs.
- Do not store sensitive salary data unnecessarily on devices.
- Protect cached financial data.
- Clear or revoke local sessions when a device is deauthorized.
- Avoid trusting user IDs or permissions received from local storage without backend verification.

Offline access must be explicitly restricted by device authorization and session policy.

---

# 27. Performance Requirements

The frontend must provide a responsive user experience.

Requirements:

- Lazy-load feature modules.
- Optimize images.
- Use pagination.
- Avoid loading large datasets unnecessarily.
- Use virtual scrolling for large lists.
- Cache frequently accessed data.
- Avoid unnecessary component re-rendering.
- Use Angular OnPush-compatible component design.
- Keep synchronization requests small.
- Avoid blocking the UI during synchronization.

The POS interface must remain responsive even when the local catalogue contains thousands of products.

---

# 28. Testing Strategy

## 28.1. Unit tests

Test:

- Components.
- Services.
- Stores.
- Validators.
- Business calculations.
- Repository implementations.
- Synchronization logic.

## 28.2. Integration tests

Test:

- API integration.
- Authentication.
- Authorization.
- Local database access.
- Synchronization workflow.
- Offline operation persistence.

## 28.3. End-to-end tests

Mandatory scenarios:

1. User login.
2. Product creation.
3. Product modification.
4. Sale creation.
5. Sale cancellation.
6. Inventory creation.
7. Inventory validation.
8. Expense registration.
9. Expense payment.
10. Salary registration.
11. Cash session opening.
12. Cash session closing.
13. Dashboard consultation.
14. Offline sale.
15. Offline inventory.
16. Synchronization after reconnection.
17. Duplicate synchronization request.
18. Permission restriction.
19. User logout.
20. Device revocation.

## 28.4. Cross-platform tests

The application must be tested on:

- Chrome.
- Firefox.
- Edge.
- Android devices.
- iPhones.

Different screen sizes and network conditions must be included.

---

# 29. Build and Deployment

## 29.1. Web application

The Web application must support:

- Production build.
- Environment-specific configuration.
- Progressive Web App capabilities.
- Service worker caching.
- Offline application shell.

The service worker must cache application resources, not blindly cache sensitive API responses.

## 29.2. Android

Build through Capacitor and Android tooling.

Requirements:

- Application icon.
- Splash screen.
- Camera permissions.
- Secure storage.
- SQLite integration.
- Network monitoring.
- Release signing.
- Google Play deployment.

## 29.3. iOS

Build through Capacitor and Xcode.

Requirements:

- Application icon.
- Splash screen.
- Camera permissions.
- Secure storage.
- SQLite integration.
- Network monitoring.
- Apple signing and provisioning.
- App Store deployment.

## 29.4. Environment configuration

Support:

- Development.
- Testing.
- Staging.
- Production.

The API base URL and other environment-specific settings must not be hardcoded in feature components.

---

# 30. Functional Acceptance Criteria

The frontend will be considered complete when:

1. Users can authenticate.
2. Navigation adapts to user permissions.
3. Products can be created and managed.
4. Product search works offline.
5. Barcode scanning works on mobile.
6. Sales can be created online and offline.
7. Sale data is persisted locally before confirmation in offline mode.
8. Inventory sessions can be managed.
9. Stock movements are displayed.
10. Suppliers and purchases can be managed.
11. Employees can be managed.
12. Expenses can be registered and paid.
13. Recurring expenses can be configured.
14. Employee and manager salaries can be managed.
15. Cash registers and sessions can be managed.
16. Partner contributions and distributions can be consulted and managed.
17. Financial dashboards display backend-calculated indicators.
18. Audit logs can be consulted by authorized users.
19. Synchronization status is visible.
20. Failed operations remain available for recovery.
21. The Web application works offline.
22. Android and iOS applications work offline.
23. All platforms use the same backend API.
24. Responsive layouts work on supported devices.
25. Sensitive information is protected.

---

# 31. Development Roadmap

## Phase 1 — Frontend Foundation

- Angular workspace.
- Shared libraries.
- Design system.
- Routing.
- Authentication.
- User session.
- Permission management.
- Responsive layouts.

## Phase 2 — Product and Stock Management

- Product catalogue.
- Categories.
- Product details.
- Stock overview.
- Stock movements.
- Barcode scanning.

## Phase 3 — Sales

- POS interface.
- Cart management.
- Checkout.
- Payment selection.
- Receipt.
- Sale history.
- Sale cancellation.

## Phase 4 — Inventory and Purchasing

- Inventory sessions.
- Inventory counting.
- Inventory validation.
- Suppliers.
- Purchase orders.
- Goods reception.

## Phase 5 — Finance

- Finance dashboard.
- Expense management.
- Recurring expenses.
- Employee management.
- Payroll.
- Manager remuneration.
- Cash management.

## Phase 6 — Partnership and Reports

- Partner management.
- Capital contributions.
- Profit distributions.
- Financial reports.
- Commercial reports.
- Audit screens.

## Phase 7 — Offline Support

- IndexedDB implementation.
- SQLite implementation.
- Local repositories.
- Offline authentication.
- Pending operation queue.
- Synchronization engine.
- Conflict handling.
- Synchronization dashboard.

Offline foundations and local persistence interfaces must be implemented from the beginning, even if the complete synchronization interface is delivered in this phase.

## Phase 8 — Mobile and Production

- Capacitor integration.
- Android configuration.
- iOS configuration.
- Native permissions.
- Device testing.
- Performance optimization.
- E2E testing.
- Production builds.
- Store publication.

---

# 32. Final Architectural Decisions

| Concern                | Decision                           |
| ---------------------- | ---------------------------------- |
| Frontend framework     | Angular                            |
| Mobile framework       | Ionic + Angular                    |
| Native runtime         | Capacitor                          |
| Architecture           | Feature-based layered architecture |
| Component style        | Standalone components              |
| State management       | Angular Signals + RxJS             |
| Forms                  | Reactive Forms                     |
| Web UI                 | Angular Material                   |
| Mobile UI              | Ionic Components                   |
| Web offline storage    | IndexedDB                          |
| Mobile offline storage | SQLite                             |
| API integration        | Angular HttpClient                 |
| Authentication         | JWT                                |
| Authorization          | Backend RBAC                       |
| Charts                 | Chart.js / ECharts                 |
| Testing                | Unit + Integration + E2E           |
| Web offline support    | PWA + Service Worker               |
| Mobile offline support | SQLite + Capacitor                 |
| Build                  | Angular CLI / Nx                   |
| Localization           | Angular i18n                       |

**Final architectural principle:**

The frontend must provide a consistent business experience across Web, Android and iOS while keeping business logic, data access and platform-specific implementations separated.

All business operations must be persisted locally when offline, and the backend must remain the authoritative source for validated business and financial data.

The architecture must allow new features and platforms to be introduced without duplicating the application's business logic.
