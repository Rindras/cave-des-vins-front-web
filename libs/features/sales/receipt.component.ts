import { Component, input } from '@angular/core';
import type { Sale } from '@cave/domain';
import { MoneyDisplayComponent, ValuePipe } from '@cave/shared';

@Component({
  selector: 'cdv-receipt',
  imports: [MoneyDisplayComponent, ValuePipe],
  host: { class: 'print-area' },
  template: `
    @let data = sale();
    <!-- eslint-disable-next-line @angular-eslint/template/i18n -->
    <h2>La Cave des Vins</h2>
    <p>
      {{ data.saleNumber }}<br />
      {{ data.createdAt | cdvValue: 'datetime' }}<br />
      {{ data.cashierName }}
    </p>
    <table>
      <tbody>
        @for (item of data.items; track item.productId) {
          <tr>
            <td>
              {{ item.quantity }} × {{ item.productName }}
              @if (item.discount > 0) {
                <br /><small
                  ><ng-container i18n>Discount</ng-container>: −<cdv-money [amount]="item.discount"
                /></small>
              }
            </td>
            <td class="numeric"><cdv-money [amount]="item.subtotal" /></td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" i18n>Total</th>
          <th class="numeric"><cdv-money [amount]="data.total" /></th>
        </tr>
        @if (data.paymentMethod) {
          <tr>
            <td>{{ data.paymentMethod | cdvValue: 'code' }}</td>
            <td class="numeric"><cdv-money [amount]="data.amountReceived ?? null" /></td>
          </tr>
        }
        @if (data.changeDue) {
          <tr>
            <td i18n>Change</td>
            <td class="numeric"><cdv-money [amount]="data.changeDue" /></td>
          </tr>
        }
      </tfoot>
    </table>
    @if (data.syncStatus !== 'SYNCED') {
      <p class="muted" i18n>Provisional number. The final number is assigned after synchronization.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 340px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td,
    th {
      padding: 4px 0;
      text-align: start;
      vertical-align: top;
    }
    tfoot tr:first-child > * {
      padding-top: var(--spacing-sm);
      border-top: 1px dashed var(--color-border);
    }
    .numeric {
      text-align: end;
    }
  `,
})
export class ReceiptComponent {
  readonly sale = input.required<Sale>();
}
