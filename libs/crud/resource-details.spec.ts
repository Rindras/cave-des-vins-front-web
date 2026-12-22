import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '@cave/core';
import { PERMISSIONS, type Permission } from '@cave/domain';
import { ConfirmService } from '@cave/shared';
import { aUser, provideTesting, until } from '@cave/testing';
import type { ResourceDefinition } from './resource';
import { ResourceDetailsPage } from './resource-details.page';

interface Sale {
  readonly id: string;
  readonly number: string;
  readonly status: string;
}

const DEFINITION: ResourceDefinition<Sale> = {
  endpoint: 'things',
  title: 'Sales',
  singular: 'sale',
  columns: [],
  heading: ({ number }) => number,
  sections: [
    { title: 'General', rows: [{ key: 'status', label: 'Status', format: 'status' }] },
    { title: 'Secret costs', permission: PERMISSIONS.userManage, rows: [] },
  ],
  related: [
    {
      title: 'History',
      path: ({ id }) => `things/${id}/audit`,
      columns: [{ key: 'action', label: 'Action' }],
    },
  ],
  actions: [
    {
      label: 'Cancel sale',
      icon: 'cancel',
      path: 'cancel',
      permission: PERMISSIONS.saleCancel,
      visible: ({ status }) => status === 'COMPLETED',
      confirm: 'Sure?',
    },
  ],
};

describe('ResourceDetailsPage', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open(...permissions: Permission[]) {
    TestBed.inject(SessionStore).start(aUser(permissions), 'online');
    const fixture = TestBed.createComponent(ResourceDetailsPage);
    fixture.componentRef.setInput('definition', DEFINITION);
    fixture.componentRef.setInput('id', '7');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const shows = (text: string) =>
      until(() => (fixture.detectChanges(), element.textContent?.includes(text) ?? false));
    const load = async (status: string) => {
      http.expectOne('/api/v1/things/7').flush({ id: '7', number: 'S-7', status });
      await until(() => http.match(({ url }) => url.endsWith('/audit')).some(answerHistory));
    };
    return { element, shows, load };
  }
  const answerHistory = (request: TestRequest) => {
    request.flush(
      { success: false, error: { code: 'ACCESS_DENIED', message: 'You are not allowed' } },
      { status: 403, statusText: 'Forbidden' },
    );
    return true;
  };
  const button = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll('button')].find((candidate) => candidate.textContent?.includes(text));

  it('shows the record even when one of its histories cannot be loaded', async () => {
    const { element, shows, load } = open();
    await load('COMPLETED');
    await shows('S-7');
    expect(element.textContent).toContain('not allowed');
    expect(element.textContent).not.toContain('Secret costs');
    expect(button(element, 'Cancel sale')).toBeUndefined();
  });

  it('runs a confirmed action, then shows the new state', async () => {
    const ask = vi.spyOn(TestBed.inject(ConfirmService), 'ask');
    const { element, shows, load } = open(PERMISSIONS.saleCancel);
    await load('COMPLETED');
    await shows('Cancel sale');

    ask.mockResolvedValueOnce(null);
    button(element, 'Cancel sale')!.click();
    await until(() => ask.mock.results.length === 1);
    http.expectNone('/api/v1/things/7/cancel');

    ask.mockResolvedValueOnce({ reason: 'Mistake' });
    button(element, 'Cancel sale')!.click();
    await until(() => ask.mock.results.length === 2);
    let sent = http.match('/api/v1/things/7/cancel');
    await until(() => (sent = [...sent, ...http.match('/api/v1/things/7/cancel')]).length > 0);
    expect(sent[0].request.body).toEqual({ reason: 'Mistake' });
    sent[0].flush({});
    await new Promise((resolve) => setTimeout(resolve));
    await load('CANCELLED');
    await shows('Cancelled');
    expect(button(element, 'Cancel sale')).toBeUndefined();
  });
});
