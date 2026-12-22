import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AppError, SessionStore } from '@cave/core';
import { PERMISSIONS } from '@cave/domain';
import { type FieldDef, buildForm } from '@cave/shared';
import { aUser, provideTesting, until } from '@cave/testing';
import { NEVER, throwError } from 'rxjs';
import type { ResourceDefinition } from './resource';
import { ResourceFormPage } from './resource-form.page';
import { ResourceListPage } from './resource-list.page';
import { resourceRoutes } from './resource.routes';
import { Submission } from './submission';

const FIELDS: readonly FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'price', label: 'Price', type: 'money', required: true },
  { key: 'cost', label: 'Cost', type: 'money', permission: PERMISSIONS.userManage },
];
const DEFINITION: ResourceDefinition = {
  endpoint: 'things',
  title: 'Things',
  singular: 'thing',
  searchable: true,
  defaultSort: 'name,asc',
  columns: [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'cost', label: 'Cost', format: 'money', permission: PERMISSIONS.userManage },
  ],
  form: { createPermission: PERMISSIONS.productCreate, fields: FIELDS },
};

const DENIED = { success: false, error: { code: 'ACCESS_DENIED', message: 'You are not allowed' } };

describe('crud pages', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTesting(), Submission] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function openList(permissions = [PERMISSIONS.productView] as Parameters<typeof aUser>[0]) {
    TestBed.inject(SessionStore).start(aUser(permissions), 'online');
    const fixture = TestBed.createComponent(ResourceListPage);
    fixture.componentRef.setInput('definition', DEFINITION);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('lists rows and hides columns and buttons the user may not see', async () => {
    const { fixture, element } = openList();
    const request = http.expectOne(({ url }) => url === '/api/v1/things');
    expect(request.request.params.keys()).toEqual(['page', 'size']);
    request.flush({ content: [{ id: '1', name: 'Rosé', cost: 5 }], totalElements: 1 });
    await fixture.whenStable();
    expect(element.textContent).toContain('Rosé');
    expect(element.textContent).not.toContain('Cost');
    expect(element.querySelector('a[href$="new"]')).toBeNull();
  });

  it('sorts every page itself, since the backend cannot', async () => {
    const { fixture, element } = openList([PERMISSIONS.productCreate]);
    const answer = () =>
      http
        .expectOne(({ url }) => url === '/api/v1/things')
        .flush({ content: ['B', 'É', 'a'].map((name, id) => ({ id, name })), totalElements: 3, last: true });
    const names = () => [...element.querySelectorAll('tbody tr')].map((row) => row.textContent?.trim()[0]);
    answer();
    await fixture.whenStable();
    expect(names()).toEqual(['a', 'B', 'É']);
    element.querySelector<HTMLButtonElement>('th button')!.click();
    fixture.detectChanges();
    answer();
    await fixture.whenStable();
    expect(names()).toEqual(['É', 'B', 'a']);
  });

  it('cancels the request that a newer one replaces', () => {
    const { fixture, element } = openList();
    const first = http.expectOne(({ url }) => url === '/api/v1/things');
    element.querySelector<HTMLButtonElement>('th button')?.click();
    fixture.componentRef.setInput('definition', { ...DEFINITION, endpoint: 'others' });
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);
    http.expectOne(({ url }) => url === '/api/v1/others').flush([]);
  });

  it('shows an understandable error and tries again', async () => {
    const { fixture, element } = openList();
    http.expectOne(({ url }) => url === '/api/v1/things').flush(DENIED, { status: 403, statusText: 'No' });
    await fixture.whenStable();
    expect(element.querySelector('[role=alert]')?.textContent).toContain('not allowed');
    element.querySelector<HTMLButtonElement>('cdv-error-state button')!.click();
    fixture.detectChanges();
    http.expectOne(({ url }) => url === '/api/v1/things').flush({ content: [], totalElements: 0 });
  });

  it('validates the form, then shows the field errors sent by the backend', async () => {
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.productCreate]), 'online');
    const fixture = TestBed.createComponent(ResourceFormPage);
    fixture.componentRef.setInput('definition', DEFINITION);
    const element = fixture.nativeElement as HTMLElement;
    await until(() => (fixture.detectChanges(), element.querySelector('form') !== null));
    const submit = () => element.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(element.textContent).not.toContain('Cost');
    submit();
    await fixture.whenStable();
    expect(element.textContent).toContain('This field is required.');
    const fill = (index: number, value: string) => {
      const input = element.querySelectorAll('input')[index];
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    fill(0, ' Rosé ');
    fill(1, '25000');
    submit();
    const request = http.expectOne('/api/v1/things');
    expect(request.request.body).toEqual({ name: 'Rosé', price: 25_000 });
    request.flush(
      {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '', details: { name: 'Already used.' } },
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await until(() => (fixture.detectChanges(), element.textContent?.includes('Already used.') ?? false));
  });

  it('creates no write route for a read-only resource', () => {
    const readOnly = { ...DEFINITION, form: undefined };
    const paths = resourceRoutes({ ...readOnly, sections: [] }).map(({ path }) => path);
    expect(paths).toEqual(['', ':id']);
  });
});

describe('Submission', () => {
  let submission: Submission;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTesting(), Submission] });
    submission = TestBed.inject(Submission);
  });

  it('ignores a second click while the first request runs', async () => {
    const request = vi.fn(() => NEVER);
    void submission.send(request);
    expect(await submission.send(request)).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not invite to repeat a request that may have been applied', async () => {
    const open = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
    await submission.send(() => throwError(() => new AppError('network', 'offline')));
    expect(open.mock.calls[0][0]).toContain('It may have been saved');
    expect(submission.busy()).toBe(false);
  });

  it('attaches backend errors to the right field', async () => {
    const form = buildForm(FIELDS, { name: 'x', price: 1 });
    const error = new AppError('validation', 'invalid', undefined, { name: 'Already used.' });
    await submission.send(() => throwError(() => error), { form });
    expect(form.get('name')?.errors).toEqual({ server: 'Already used.' });
  });
});
