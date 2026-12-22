import { TestBed } from '@angular/core/testing';
import { AppLifecycle, AuthService, NetworkMonitor, SessionStore } from '@cave/core';
import { type FakeLifecycle, type FakeNetwork, aUser, provideTesting } from '@cave/testing';
import { SyncEngineService } from './sync-engine.service';
import { SyncSchedulerService } from './sync-scheduler.service';

describe('SyncSchedulerService', () => {
  const settle = async () => {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  };

  function setUp() {
    TestBed.configureTestingModule({ providers: provideTesting() });
    const run = vi.spyOn(TestBed.inject(SyncEngineService), 'run').mockResolvedValue();
    const restore = vi.spyOn(TestBed.inject(AuthService), 'restore').mockResolvedValue();
    TestBed.inject(SyncSchedulerService);
    return {
      run,
      restore,
      session: TestBed.inject(SessionStore),
      network: TestBed.inject(NetworkMonitor) as FakeNetwork,
      lifecycle: TestBed.inject(AppLifecycle) as FakeLifecycle,
    };
  }

  it('waits for a user, then runs at sign-in, on reconnection and in the foreground', async () => {
    const { run, session, network, lifecycle } = setUp();
    await settle();
    expect(run).not.toHaveBeenCalled();
    session.start(aUser(), 'online');
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
    network.online.set(false);
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
    network.online.set(true);
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
    lifecycle.resumed.set(1);
    await settle();
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('confirms an offline session with the server before sending its work', async () => {
    const { run, restore, session } = setUp();
    session.start(aUser(), 'offline');
    await settle();
    expect(restore).toHaveBeenCalledBefore(run);
  });
});
