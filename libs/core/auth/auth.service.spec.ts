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
  SessionStore,
} from '@cave/core';
import { type FakeNetwork, type MemoryDatabase, aUser, provideTesting, until } from '@cave/testing';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1/auth';
const CREDENTIALS = { username: 'Cashier', password: 'correct horse battery' };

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
    (await next(`${API}/login`)).flush({ accessToken: 'one' });
    (await next(`${API}/me`)).flush(aUser());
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
      expect(await vault.open(CREDENTIALS)).toEqual(aUser());
    });

    it('is erased when the device is revoked', async () => {
      await login();
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush(
        { code: 'DEVICE_REVOKED' },
        { status: 401, statusText: 'Unauthorized' },
      );
      await restored;
      expect(session.authenticated()).toBe(false);
      expect(await vault.available()).toBe(false);
    });
  });

  describe('restoring a session', () => {
    it('confirms an offline session with the server', async () => {
      session.start(aUser(), 'offline');
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush({ accessToken: 'one' });
      (await next(`${API}/me`)).flush(aUser());
      await restored;
      expect(session.mode()).toBe('online');
    });

    it('ends when the server session belongs to someone else', async () => {
      session.start(aUser([], 'user-1'), 'offline');
      const restored = auth.restore();
      (await next(`${API}/refresh`)).flush({ accessToken: 'one' });
      (await next(`${API}/me`)).flush(aUser([], 'user-2'));
      await restored;
      expect(session.authenticated()).toBe(false);
    });
  });

  describe('interceptors', () => {
    const get = (path = '/api/v1/products') => firstValueFrom(TestBed.inject(HttpClient).get(path));
    const unauthorized = { status: 401, statusText: 'Unauthorized' };

    it('refreshes once for concurrent requests, then repeats them with the new token', async () => {
      await login();
      const results = Promise.all([get(), get()]);
      http.match('/api/v1/products').forEach((request) => request.flush(null, unauthorized));
      (await next(`${API}/refresh`)).flush({ accessToken: 'two' });
      let repeated: TestRequest[] = [];
      await until(() => (repeated = [...repeated, ...http.match('/api/v1/products')]).length === 2);
      repeated.forEach((request) => {
        expect(request.request.headers.get('Authorization')).toBe('Bearer two');
        request.flush('ok');
      });
      expect(await results).toEqual(['ok', 'ok']);
    });

    it('does not loop when the new token is refused as well', async () => {
      await login();
      const result = expect(get()).rejects.toMatchObject({ kind: 'authentication' });
      http.expectOne('/api/v1/products').flush(null, unauthorized);
      (await next(`${API}/refresh`)).flush({ accessToken: 'two' });
      (await next('/api/v1/products')).flush(null, unauthorized);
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

    it('repeats a POST after a connection loss only when it has an idempotency key', async () => {
      const client = TestBed.inject(HttpClient);
      const plain = expect(firstValueFrom(client.post('/api/v1/x', {}))).rejects.toMatchObject({
        kind: 'network',
      });
      http.expectOne('/api/v1/x').error(new ProgressEvent('error'));
      await plain;
      const keyed = firstValueFrom(client.post('/api/v1/y', {}, { headers: { 'Idempotency-Key': 'k' } }));
      http.expectOne('/api/v1/y').error(new ProgressEvent('error'));
      (await next('/api/v1/y')).flush('ok');
      expect(await keyed).toBe('ok');
    });

    it('hides technical details of server failures', async () => {
      const client = TestBed.inject(HttpClient);
      const failed = expect(firstValueFrom(client.post('/api/v1/x', {}))).rejects.toSatisfy(
        (error: AppError) => error.kind === 'server' && !error.message.includes('NullPointer'),
      );
      http
        .expectOne('/api/v1/x')
        .flush({ message: 'NullPointerException' }, { status: 500, statusText: 'Error' });
      await failed;
    });
  });
});
