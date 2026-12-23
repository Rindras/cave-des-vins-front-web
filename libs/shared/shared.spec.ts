import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { Clock } from '@cave/core';
import { BusinessDateAdapter, DateRangePickerComponent, FormatterService } from '@cave/shared';
import { provideTesting } from '@cave/testing';
import { type FieldDef, buildForm, readChanges, readForm } from './forms';
import { codeLabel, statusPresentation } from './utilities';
import { dateOrderValidator } from './validators';

describe('shared', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTesting() }));

  it('formats amounts, dates and empty values', () => {
    const formatter = TestBed.inject(FormatterService);
    expect(formatter.money(45_000).replace(/\s/g, ' ')).toBe('45 000 Ar');
    expect(formatter.format('2026-03-01', 'date')).toBe('01/03/2026');
    expect(formatter.format('2026-03', 'date')).toBe('03/2026');
    expect(formatter.format('2026-03-31T22:30:00Z', 'datetime')).toContain('01/04/2026');
    expect(formatter.format(2_550, 'percent')).toBe('25,5 %');
    expect(formatter.format(['CASH', 'BANK_CARD'], 'list')).toBe('Cash, Card');
    expect(formatter.format(null, 'money')).toBe('—');
  });

  it('keeps unknown codes readable', () => {
    expect(codeLabel('STOCK_TRANSFER')).toBe('Stock transfer');
    expect(statusPresentation('SOMETHING_NEW')).toEqual({ label: 'Something new', tone: 'neutral' });
  });

  it('converts form values both ways', () => {
    const fields: FieldDef[] = [
      { key: 'share', label: '', type: 'percent' },
      { key: 'amount', label: '', type: 'money', required: true, min: 1 },
      { key: 'note', label: '', type: 'text' },
    ];
    const form = buildForm(fields, { share: 2_550, amount: 0 });
    expect(form.value['share']).toBe(25.5);
    expect(form.get('amount')?.errors).toHaveProperty('min');
    form.setValue({ share: 33.33, amount: '1.5', note: '  ' });
    expect(form.get('amount')?.errors).toHaveProperty('integer');
    form.patchValue({ amount: '2' });
    expect(readForm(fields, form)).toEqual({ share: 3_333, amount: 2, note: '' });
  });

  it('checks date order', () => {
    const group = new FormGroup(
      { from: new FormControl('2026-02-01'), to: new FormControl('2026-01-01') },
      dateOrderValidator('from', 'to'),
    );
    expect(group.errors).toEqual({ dateOrder: { startKey: 'from', endKey: 'to' } });
  });

  it('reads and writes calendar dates without a timezone', () => {
    const adapter = TestBed.runInInjectionContext(() => new BusinessDateAdapter());
    expect(adapter.parse('1/3/2026', 'date')).toBe('2026-03-01');
    expect(adapter.parse('2026-03-01', 'date')).toBe('2026-03-01');
    expect(adapter.parse('12/2026', 'month')).toBe('2026-12');
    expect(adapter.parse(' ', 'date')).toBeNull();
    for (const wrong of ['31/02/2026', '01/03/20', '2026-03', 'tomorrow']) {
      expect(adapter.isValid(adapter.parse(wrong, 'date')!), wrong).toBe(false);
    }
    expect(adapter.format('2026-03-01', 'date')).toBe('01/03/2026');
    expect(adapter.format('2026-03', 'month')).toBe('03/2026');
    expect(adapter.addCalendarMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(adapter.addCalendarYears('2028-02-29', -1)).toBe('2027-02-28');
    expect(adapter.addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(adapter.getDayOfWeek('2026-03-01')).toBe(0);
    expect(adapter.getDayOfWeekNames('long')[0]).toBe('Sunday');
    expect(adapter.deserialize('')).toBeNull();
  });

  it('switches period from the presets', async () => {
    vi.spyOn(TestBed.inject(Clock), 'today').mockReturnValue('2026-03-15');
    const fixture = TestBed.createComponent(DateRangePickerComponent);
    fixture.componentRef.setInput('range', { from: '2026-03-01', to: '2026-03-15' });
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelectorAll('button')[3].click();
    expect(fixture.componentInstance.range()).toEqual({ from: '2026-01-01', to: '2026-03-15' });
  });

  it('sends only what was changed, and reports what the backend cannot erase', () => {
    const fields: FieldDef[] = [
      { key: 'name', label: '', type: 'text' },
      { key: 'phone', label: '', type: 'text' },
      { key: 'code', label: '', type: 'text', unique: true },
      { key: 'amount', label: '', type: 'money' },
    ];
    const original = { name: 'A', phone: '1', code: 'X', amount: 5 };
    const form = buildForm(fields, original);
    expect(readChanges(fields, form, original)).toEqual({ body: {}, notErasable: [] });
    form.patchValue({ phone: ' ', amount: '7' });
    expect(readChanges(fields, form, original)).toEqual({ body: { phone: '', amount: 7 }, notErasable: [] });
    form.patchValue({ code: '', amount: '' });
    expect(readChanges(fields, form, original).notErasable).toEqual(['code', 'amount']);
  });
});
