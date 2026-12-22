import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { Clock } from '@cave/core';
import { DateRangePickerComponent, FileUploadComponent, FormatterService } from '@cave/shared';
import { provideTesting } from '@cave/testing';
import { type FieldDef, buildForm, readForm } from './forms';
import { codeLabel, statusPresentation } from './utilities';
import { dateOrderValidator, fileError } from './validators';

describe('shared', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: provideTesting() }));

  it('formats amounts, dates and empty values', () => {
    const formatter = TestBed.inject(FormatterService);
    expect(formatter.money(45_000).replace(/\s/g, ' ')).toBe('45 000 Ar');
    expect(formatter.format('2026-03-01', 'date')).toBe('01/03/2026');
    expect(formatter.format('2026-03-31T22:30:00Z', 'datetime')).toContain('01/04/2026');
    expect(formatter.format(2_550, 'percent')).toBe('25,5 %');
    expect(formatter.format(['CASH', 'CARD'], 'list')).toBe('Cash, Card');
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

  it('checks date order and uploaded files', () => {
    const group = new FormGroup(
      { from: new FormControl('2026-02-01'), to: new FormControl('2026-01-01') },
      dateOrderValidator('from', 'to'),
    );
    expect(group.errors).toEqual({ dateOrder: true });
    const file = new File(['x'.repeat(20)], 'a.png', { type: 'image/png' });
    expect(fileError(file, ['image/png'], 100)).toBeNull();
    expect(fileError(file, ['image/png'], 10)).toContain('too large');
    expect(fileError(file, ['application/pdf'], 100)).toContain('not accepted');
  });

  it('switches period from the presets', async () => {
    vi.spyOn(TestBed.inject(Clock), 'today').mockReturnValue('2026-03-15');
    const fixture = TestBed.createComponent(DateRangePickerComponent);
    fixture.componentRef.setInput('range', { from: '2026-03-01', to: '2026-03-15' });
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelectorAll('button')[3].click();
    expect(fixture.componentInstance.range()).toEqual({ from: '2026-01-01', to: '2026-03-15' });
  });

  it('refuses an unexpected file without changing the form', async () => {
    const fixture = TestBed.createComponent(FileUploadComponent);
    fixture.componentRef.setInput('label', 'Image');
    fixture.componentRef.setInput('accept', ['image/png']);
    const changed = vi.fn();
    fixture.componentInstance.registerOnChange(changed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const picker = element.querySelector('input')!;
    Object.defineProperty(picker, 'files', { value: [new File(['x'], 'a.exe', { type: 'application/x' })] });
    picker.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelector('[role=alert]')).not.toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });
});
