import { Component, input, output } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

@Component({
  selector: 'cdv-search-input',
  imports: [MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <mat-form-field subscriptSizing="dynamic">
      <mat-icon matIconPrefix>search</mat-icon>
      <input
        #box
        matInput
        type="search"
        autocomplete="off"
        [value]="value()"
        [placeholder]="placeholder()"
        [attr.aria-label]="placeholder()"
        (input)="terms.next(box.value)"
        (keydown.enter)="submitted.emit(box.value); box.select()"
      />
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
      flex: 1 1 240px;
      max-width: 480px;
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class SearchInputComponent {
  readonly placeholder = input($localize`Search`);
  readonly value = input('');
  protected readonly terms = new Subject<string>();
  readonly search = outputFromObservable(this.terms.pipe(debounceTime(200), distinctUntilChanged()));
  /** Enter key, which is also what USB barcode readers send after a code. */
  readonly submitted = output<string>();
}
