import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SessionStore } from '@cave/core';
import { PERMISSIONS, type Permission } from '@cave/domain';
import { aUser, provideTesting } from '@cave/testing';
import { applicationRoutes } from './feature.routes';
import { activeItem } from './navigation';
import { ShellStore } from './shell.store';

@Component({ selector: 'cdv-test-layout', template: '' })
class TestLayout {}

describe('shell', () => {
  let router: Router;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: provideTesting(applicationRoutes(() => TestLayout)),
    });
    router = TestBed.inject(Router);
    session = TestBed.inject(SessionStore);
  });

  const visit = async (url: string) => {
    await router.navigateByUrl(url);
    return router.url;
  };
  const signIn = (mode: 'online' | 'offline', ...permissions: Permission[]) =>
    session.start(aUser(permissions), mode);

  it('sends visitors to the login page and remembers the destination', async () => {
    expect(await visit('/sync')).toBe('/login?returnUrl=%2Fsync');
    expect(await visit('/users/new')).toBe('/login?returnUrl=%2Fusers%2Fnew');
  });

  it('refuses pages the user has no permission for', async () => {
    signIn('online', PERMISSIONS.saleCreate);
    expect(await visit('/payroll')).toBe('/forbidden');
    expect(await visit('/users')).toBe('/forbidden');
    expect(await visit('/sales/pos')).toBe('/sales/pos');
  });

  it('limits an offline session to the pages that work offline', async () => {
    signIn('offline', PERMISSIONS.saleCreate, PERMISSIONS.expenseView, PERMISSIONS.productView);
    expect(await visit('/products')).toBe('/offline');
    expect(await visit('/sales')).toBe('/offline');
    expect(await visit('/finance')).toBe('/finance');
    expect(await visit('/sales/pos')).toBe('/sales/pos');
    expect(await visit('/sync')).toBe('/sync');
  });

  it('shows only the permitted menu entries and highlights the most specific one', () => {
    signIn('online', PERMISSIONS.saleCreate);
    const paths = TestBed.inject(ShellStore)
      .navigation()
      .map(({ path }) => path);
    expect(paths).toEqual(['/dashboard', '/sales/pos', '/sales', '/sync']);
    expect(activeItem('/sales/pos?x=1')?.path).toBe('/sales/pos');
    expect(activeItem('/sales/42')?.path).toBe('/sales');
  });
});
