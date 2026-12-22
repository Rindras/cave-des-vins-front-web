import { Injectable, signal } from '@angular/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { AppLifecycle, BarcodeScanner, NetworkMonitor, RefreshTokenVault } from '@cave/core';

const REFRESH_TOKEN_KEY = 'refresh-token';

// These services live as long as the application, so their native listeners are never removed.

@Injectable()
export class NativeNetworkMonitor extends NetworkMonitor {
  private readonly state = signal(navigator.onLine);
  readonly online = this.state.asReadonly();

  constructor() {
    super();
    void Network.addListener('networkStatusChange', ({ connected }) => this.state.set(connected));
    void Network.getStatus().then(({ connected }) => this.state.set(connected));
  }
}

@Injectable()
export class NativeLifecycle extends AppLifecycle {
  private readonly count = signal(0);
  readonly resumed = this.count.asReadonly();

  constructor() {
    super();
    void App.addListener('resume', () => this.count.update((value) => value + 1));
  }
}

/** Keychain on iOS, Keystore on Android. */
@Injectable()
export class SecureRefreshTokenVault extends RefreshTokenVault {
  readonly persistent = true;

  read(): Promise<string | null> {
    return SecureStorage.getItem(REFRESH_TOKEN_KEY);
  }

  write(token: string | null): Promise<void> {
    return token
      ? SecureStorage.setItem(REFRESH_TOKEN_KEY, token)
      : SecureStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

@Injectable()
export class CameraBarcodeScanner extends BarcodeScanner {
  readonly supported = Capacitor.isNativePlatform();

  async scan(): Promise<string | null> {
    const { BarcodeScanner: Scanner } = await import('@capacitor-mlkit/barcode-scanning');
    if (Capacitor.getPlatform() === 'android') {
      const { available } = await Scanner.isGoogleBarcodeScannerModuleAvailable();
      if (!available) {
        // Downloaded once by Google Play services; scanning then works offline.
        await Scanner.installGoogleBarcodeScannerModule();
      }
    }
    const { camera } = await Scanner.requestPermissions();
    if (camera !== 'granted' && camera !== 'limited') {
      throw new Error('Camera permission denied');
    }
    const { barcodes } = await Scanner.scan();
    return barcodes[0]?.rawValue ?? null;
  }
}
