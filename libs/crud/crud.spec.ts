import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppError, SessionStore } from '@cave/core';
import { PERMISSIONS } from '@cave/domain';
import { type FieldDef, buildForm } from '@cave/shared';
import { aUser, provideTesting, until } from '@cave/testing';
import { NEVER, of, throwError } from 'rxjs';
import type { ResourceDefinition } from './resource';
import { ResourceFormPage } from './resource-form.page';
import { ResourceListPage } from './resource-list.page';
import { resourceRoutes } from './resource.routes';
import { Submission } from './submission';

const FIELDS: readonly FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'price', label: 'Price', type: 'money', required: true },
  { key: 'cost', label: 'Cost', type: 'money', permission: PERMISSIONS.costView },
];
const DEFINITION: ResourceDefinition = {
  endpoint: 'things',
  title: 'Things',
  singular: 'thing',
  searchable: true,
  defaultSort: 'name,asc',
  columns: [
    { key: 'name', label: 'Name', sortable: true },
    { key: 'cost', label: 'Cost', format: 'money', permission: PERMISSIONS.costView },
  ],
  form: { createPermission: PERMISSIONS.productManage, fields: FIELDS },
};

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
    expect(request.request.params.get('sort')).toBe('name,asc');
    request.flush({ content: [{ id: '1', name: 'Rosé', cost: 5 }], totalElements: 1 });
    await fixture.whenStable();
    expect(element.textContent).toContain('Rosé');
    expect(element.textContent).not.toContain('Cost');
    expect(element.querySelector('a[href$="new"]')).toBeNull();
  });

  it('sorts through the backend and cancels the request it replaces', async () => {
    const { fixture, element } = openList([PERMISSIONS.productManage]);
    http
      .expectOne(({ url }) => url === '/api/v1/things')
      .flush({ content: [{ id: '1', name: 'A' }], totalElements: 1 });
    await fixture.whenStable();
    const sort = () => element.querySelector<HTMLButtonElement>('th button')!.click();
    sort();
    fixture.detectChanges();
    const replaced = http.expectOne(({ params }) => params.get('sort') === 'name,desc');
    sort();
    fixture.detectChanges();
    expect(replaced.cancelled).toBe(true);
    http
      .expectOne(({ params }) => params.get('sort') === 'name,asc')
      .flush({ content: [], totalElements: 0 });
  });

  it('shows an understandable error and tries again', async () => {
    const { fixture, element } = openList();
    http.expectOne(({ url }) => url === '/api/v1/things').flush(null, { status: 403, statusText: 'No' });
    await fixture.whenStable();
    expect(element.querySelector('[role=alert]')?.textContent).toContain('not allowed');
    element.querySelector<HTMLButtonElement>('cdv-error-state button')!.click();
    fixture.detectChanges();
    http.expectOne(({ url }) => url === '/api/v1/things').flush({ content: [], totalElements: 0 });
  });

  it('validates the form, then shows the field errors sent by the backend', async () => {
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.productManage]), 'online');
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
    request.flush({ fieldErrors: { name: 'Already used.' } }, { status: 422, statusText: 'Unprocessable' });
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
    void submission.send({}, request);
    expect(await submission.send({}, request)).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('keeps the key while the outcome is unknown, and changes it otherwise', async () => {
    const keys: string[] = [];
    const answer = (error: AppError | null) => (key: string) => {
      keys.push(key);
      return error ? throwError(() => error) : of('ok');
    };
    await submission.send({ a: 1 }, answer(new AppError('network', 'offline')));
    await submission.send({ a: 1 }, answer(new AppError('network', 'offline')));
    await submission.send({ a: 2 }, answer(new AppError('validation', 'invalid')));
    await submission.send({ a: 2 }, answer(null));
    expect(keys[1]).toBe(keys[0]);
    expect(new Set(keys).size).toBe(3);
  });

  it('attaches backend errors to the right field', async () => {
    const form = buildForm(FIELDS, { name: 'x', price: 1 });
    const error = new AppError('validation', 'invalid', undefined, { name: 'Already used.' });
    await submission.send({}, () => throwError(() => error), { form });
    expect(form.get('name')?.errors).toEqual({ server: 'Already used.' });
  });
});
