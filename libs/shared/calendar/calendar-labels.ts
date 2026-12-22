import { Injectable } from '@angular/core';
import { MatDatepickerIntl } from '@angular/material/datepicker';

/** Angular Material's own texts are not part of the application's translations. */
@Injectable()
export class CalendarLabels extends MatDatepickerIntl {
  override calendarLabel = $localize`Calendar`;
  override openCalendarLabel = $localize`Open the calendar`;
  override closeCalendarLabel = $localize`Close the calendar`;
  override prevMonthLabel = $localize`Previous month`;
  override nextMonthLabel = $localize`Next month`;
  override prevYearLabel = $localize`Previous year`;
  override nextYearLabel = $localize`Next year`;
  override prevMultiYearLabel = $localize`Previous 24 years`;
  override nextMultiYearLabel = $localize`Next 24 years`;
  override switchToMonthViewLabel = $localize`Choose a day`;
  override switchToMultiYearViewLabel = $localize`Choose a month and a year`;
  override formatYearRangeLabel = (start: string, end: string): string =>
    $localize`${start}:start: to ${end}:end:`;
}
