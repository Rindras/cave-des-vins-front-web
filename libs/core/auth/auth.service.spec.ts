import { HttpClient } from '@angular/common/http';
import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  AppError,
  AuthService,
  Clock,
  LocalDatabase,
  METADATA_KEYS,
  NetworkMonitor,
  OfflineVaultService,
  RefreshTokenVault,
  REQUEST_TIMEOUT_MS,
  SessionStore,
} from '@cave/core';
import { type FakeNetwork, type MemoryDatabase, aUser, provideTesting, until } from '@cave/testing';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1/auth';
const CREDENTIALS = { username: 'Cashier', password: 'correct horse battery' };

const answer = (data: unknown) => ({ success: true, data, timestamp: '2026-03-01T10:00:00' });
const tokens = (name: string) =>
  answer({ accessToken: name, refreshToken: `refresh-${name}`, permissions: ['SALE_CREATE'] });
const account = (id = 1) => answer({ id, username: 'cashier', email: null, roles: ['CASHIER'] });

describe('authentication', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let session: SessionStore;
  let network: FakeNetwork;
  let vault: OfflineVaultService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    session = TestBed.inject(SessionStore);
    network = TestBed.inject(NetworkMonitor) as FakeNetwork;
    vault = TestBed.inject(OfflineVaultService);
  });
  afterEach(() => http.verify());

  async function next(url: string): Promise<TestRequest> {
    let found: TestRequest[] = [];
    await until(() => (found = http.match(url)).length > 0);
    expect(found).toHaveLength(1);
    return found[0];
  }

  async function login(remember = true): Promise<void> {
    const done = auth.login(CREDENTIALS, remember);
    (await next(`${API}/login`)).flush(tokens('one'));
    (await next('/api/v1/users/me')).flush(account());
    await done;
  }

  describe('offline sign-in', () => {
    it('accepts the same password and never stores it', async () => {
      await login();
      const stored = await (TestBed.inject(LocalDatabase) as MemoryDatabase).repository('metadata').getAll();
      expect(JSON.stringify(stored)).not.toContain(CREDENTIALS.password);
      session.clear();
      network.online.set(false);
      await auth.login({ ...CREDENTIALS, username: 'cashier ' }, true);
      expect(session.mode()).toBe('offline');
    });

    it('refuses a wrong password, an unknown user and a device that was not remembered', async () => {
      await login();
      network.online.set(false);
      await expect(auth.login({ ...CREDENTIALS, password: 'wrong' }, true)).rejects.toThrow(AppError);
      await expect(auth.login({ ...CREDENTIALS, username: 'manager' }, true)).rejects.toThrow(AppError);
      network.online.set(true);
      await login(false);
      expect(await vault.available()).toBe(false);
    });

    it('does not blame the password when the server is down', async () => {
      const refused = expect(auth.login(CREDENTIALS, true)).rejects.toMatchObject({ kind: 'network' });
      (await next(`${API}/login`)).error(new ProgressEvent('error'));
      await refused;
    });

    it('refuses an envelope that was tampered with', async () => {
      await login();
      const metadata = TestBed.inject(LocalDatabase).repository('metadata');
      const entry = (await metadata.getById(METADATA_KEYS.offlineEnvelopes))!;
      const envelopes = entry.value as Record<string, { data: number[] }>;
      envelopes['cashier'].data[4] ^= 1;
      await metadata.save(entry);
      expect(await vault.open(CREDENTIALS)).toBeNull();
    });

    it('expires, and refuses a clock set back', async () => {
      await login();
      const clock = vi.spyOn(TestBed.inject(Clock), 'now');
      clock.mockReturnValue(new Date(Date.now() + 73 * 3_600_000).toISOString());
      expect(await vault.open(CREDENTIALS)).toBeNull();
      clock.mockReturnValue(new Date(Date.now() - 3_600_000).toISOString());
      expect(await vault.open(CREDENTIALS)).toBeNull();
      clock.mockRestore();
      expect(await vault.open(CREDENTIALS)).toMatchObject({
        profile: { id: '1', permissions: ['SALE_CREATE'] },
        refreshToken: 'refresh-one',
      });
    });

    it('sends the work done offline once reconnected, without asking for the password again', async () => {
      await login();
      session.clear();
      await TestBed.inject(RefreshTokenVault).write(null);
      network.online.set(false);
      await auth.login(CREDENTIALS, true);
      network.online.set(true);
      const restored = auth.restore();
      const refresh = await next(`${API}/refresh`);
      expect(refresh.request.body).toEqual({ refreshToken: 'refresh-one' });
      refresh.flush(tokens('two'));
      (await next('/api/v1/users/me')).flush(account());
      await restored;
      expect(session.mode()).toBe('online');
      // The backend accepts a refresh token once, so the sealed one must have been replaced.
      expect(await vault.open(CREDENTIALS)).toMatchObject({ refreshToken: 'refresh-two' });
    });

    it('ends the session when the server refuses to renew it', async () => {
      await login();
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush(
        { success: false, error: { code: 'INVALID_TOKEN', message: 'No' } },
        { status: 401, statusText: 'Unauthorized' },
      );
      await restored;
      expect(session.authenticated()).toBe(false);
    });
  });

  describe('restoring a session', () => {
    it('confirms an offline session with the server', async () => {
      session.start(aUser([], '1'), 'offline');
      await TestBed.inject(RefreshTokenVault).write('refresh-zero');
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush(tokens('one'));
      (await next('/api/v1/users/me')).flush(account());
      await restored;
      expect(session.mode()).toBe('online');
    });

    it('ends when the server session belongs to someone else', async () => {
      session.start(aUser([], '1'), 'offline');
      await TestBed.inject(RefreshTokenVault).write('refresh-zero');
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush(tokens('one'));
      (await next('/api/v1/users/me')).flush(account(2));
      await restored;
      expect(session.authenticated()).toBe(false);
    });
  });

  describe('interceptors', () => {
    const get = (path = '/api/v1/products') => firstValueFrom(TestBed.inject(HttpClient).get(path));
    /** What the backend answers to an expired token: no body. */
    const expired = { status: 403, statusText: 'Forbidden' };

    it('refreshes once for concurrent requests, then repeats them with the new token', async () => {
      await login();
      const results = Promise.all([get(), get()]);
      http.match('/api/v1/products').forEach((request) => request.flush(null, expired));
      (await next(`${API}/refresh`)).flush(tokens('two'));
      let repeated: TestRequest[] = [];
      await until(() => (repeated = [...repeated, ...http.match('/api/v1/products')]).length === 2);
      repeated.forEach((request) => {
        expect(request.request.headers.get('Authorization')).toBe('Bearer two');
        request.flush('ok');
      });
      expect(await results).toEqual(['ok', 'ok']);
    });

    it('renews the token for a file too, whose empty answer is not empty for the browser', async () => {
      await login();
      const file = firstValueFrom(
        TestBed.inject(HttpClient).get('/api/v1/files/x', { responseType: 'blob' }),
      );
      http.expectOne('/api/v1/files/x').flush(new Blob(), expired);
      (await next(`${API}/refresh`)).flush(tokens('two'));
      (await next('/api/v1/files/x')).flush(new Blob(['abc']));
      expect((await file).size).toBe(3);
    });

    it('does not loop when the new token is refused as well', async () => {
      await login();
      const result = expect(get()).rejects.toMatchObject({ kind: 'authentication' });
      http.expectOne('/api/v1/products').flush(null, expired);
      (await next(`${API}/refresh`)).flush(tokens('two'));
      (await next('/api/v1/products')).flush(null, expired);
      await result;
    });

    it('never sends the token to another host', async () => {
      await login();
      const result = get('https://example.com/api/v1/products');
      const request = http.expectOne('https://example.com/api/v1/products');
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush('ok');
      await result;
    });

    it('repeats reads after a connection loss, but never writes', async () => {
      const client = TestBed.inject(HttpClient);
      const write = expect(firstValueFrom(client.post('/api/v1/x', {}))).rejects.toMatchObject({
        kind: 'network',
      });
      http.expectOne('/api/v1/x').error(new ProgressEvent('error'));
      await write;
      const read = get();
      http.expectOne('/api/v1/products').error(new ProgressEvent('error'));
      (await next('/api/v1/products')).flush(answer('ok'));
      expect(await read).toBe('ok');
    });

    it('treats the 504 of the service worker as a lost connection, not as a server failure', async () => {
      const write = expect(
        firstValueFrom(TestBed.inject(HttpClient).post('/api/v1/x', {})),
      ).rejects.toMatchObject({ kind: 'network' });
      http.expectOne('/api/v1/x').flush(null, { status: 504, statusText: 'Gateway Timeout' });
      await write;
    });

    it('words the refusals of the backend itself, since it writes in English only', async () => {
      const refused = expect(
        firstValueFrom(TestBed.inject(HttpClient).post('/api/v1/x', {})),
      ).rejects.toMatchObject({
        message: 'This SKU is already used.',
        serverMessage: 'SKU already in use: 1',
      });
      const request = http.expectOne('/api/v1/x');
      expect(request.request.headers.get('Accept-Language')).toBe('en');
      request.flush(
        { success: false, error: { code: 'SKU_TAKEN', message: 'SKU already in use: 1' } },
        { status: 409, statusText: 'Conflict' },
      );
      await refused;
    });

    it('distinguishes a missing permission from an expired session', async () => {
      await login();
      const refused = expect(get()).rejects.toMatchObject({ kind: 'authorization' });
      http
        .expectOne('/api/v1/products')
        .flush({ success: false, error: { code: 'ACCESS_DENIED', message: 'No' } }, expired);
      await refused;
    });

    it('asks for a new sign-in without a request when nothing can be renewed', async () => {
      const refused = expect(get()).rejects.toMatchObject({ kind: 'authentication' });
      http.expectOne('/api/v1/products').flush(null, expired);
      await refused;
    });

    it('limits how long every request may take', () => {
      TestBed.inject(HttpClient).get('/api/v1/products').subscribe();
      expect(http.expectOne('/api/v1/products').request.timeout).toBe(REQUEST_TIMEOUT_MS);
    });

    it('hides technical details of server failures', async () => {
      const client = TestBed.inject(HttpClient);
      const failed = expect(firstValueFrom(client.post('/api/v1/x', {}))).rejects.toSatisfy(
        (error: AppError) => error.kind === 'server' && !error.message.includes('NullPointer'),
      );
      http
        .expectOne('/api/v1/x')
        .flush(
          { success: false, error: { code: 'INTERNAL_ERROR', message: 'NullPointerException' } },
          { status: 500, statusText: 'Error' },
        );
      await failed;
    });
  });
});
