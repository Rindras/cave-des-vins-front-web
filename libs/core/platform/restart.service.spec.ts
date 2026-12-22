import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  AuthService,
  LocalDatabase,
  METADATA_KEYS,
  NetworkMonitor,
  OfflineVaultService,
  RefreshTokenVault,
  RestartService,
  SessionStore,
} from '@cave/core';
import { type FakeNetwork, MemoryDatabase, aUser, provideTesting } from '@cave/testing';

const CREDENTIALS = { username: 'cashier', password: 'correct horse battery' };

describe('restart', () => {
  let database: MemoryDatabase;

  /** A new page with the same storage. */
  function open(): RestartService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideTesting(), { provide: LocalDatabase, useValue: database }],
    });
    (TestBed.inject(NetworkMonitor) as FakeNetwork).online.set(false);
    const service = TestBed.inject(RestartService);
    vi.spyOn(service as unknown as { reload(): void }, 'reload').mockReturnValue();
    return service;
  }
  const stored = () => database.repository('metadata').getById(METADATA_KEYS.restart);

  beforeEach(() => {
    database = new MemoryDatabase();
    sessionStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('continues the session offline, including the token and the offline key', async () => {
    let restart = open();
    const vault = TestBed.inject(OfflineVaultService);
    TestBed.inject(AuthService);
    await vault.seal(CREDENTIALS, aUser(), 'refresh-one');
    await TestBed.inject(RefreshTokenVault).write('refresh-one');
    TestBed.inject(SessionStore).start(aUser(), 'offline');
    await restart.restart();

    restart = open();
    await restart.load();
    await TestBed.inject(AuthService).restore();
    expect(TestBed.inject(SessionStore).user()).toEqual(aUser());
    expect(await TestBed.inject(RefreshTokenVault).read()).toBe('refresh-one');
    expect(await stored()).toBeNull();
    // The key still works: a renewed token is sealed without the password.
    await TestBed.inject(OfflineVaultService).renew('refresh-two');
    expect(await TestBed.inject(OfflineVaultService).open(CREDENTIALS)).toMatchObject({
      refreshToken: 'refresh-two',
    });
    TestBed.inject(HttpTestingController).verify();
  });

  it('gives nothing to another tab, and leaves it to the tab that restarts', async () => {
    let restart = open();
    restart.keep('cart', () => 'lines');
    await restart.restart();
    const tab = { ...sessionStorage };
    sessionStorage.clear();
    restart = open();
    await restart.load();
    expect(restart.take('cart')).toBeUndefined();

    Object.entries(tab).forEach(([key, value]) => sessionStorage.setItem(key, String(value)));
    restart = open();
    await restart.load();
    expect(restart.take('cart')).toBe('lines');
    expect(restart.take('cart')).toBeUndefined();
  });

  it('erases what was left for more than a minute', async () => {
    let restart = open();
    restart.keep('cart', () => 'lines');
    await restart.restart();
    const later = Date.now() + 61_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    restart = open();
    await restart.load();
    expect(restart.take('cart')).toBeUndefined();
    expect(await stored()).toBeNull();
  });

  it('still restarts when nothing can be stored', async () => {
    const restart = open();
    const reload = vi.spyOn(restart as unknown as { reload(): void }, 'reload');
    vi.spyOn(console, 'error').mockReturnValue();
    database.failure = new Error('Disk full');
    await restart.restart();
    expect(reload).toHaveBeenCalled();
  });
});
