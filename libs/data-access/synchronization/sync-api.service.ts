import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_PATHS, APP_CONFIG, silentContext } from '@cave/core';
import type { PendingOperation, SyncAcknowledgment, SyncChanges } from '@cave/domain';
import type { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SyncApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;

  push(deviceId: string, operations: readonly PendingOperation[]): Observable<readonly SyncAcknowledgment[]> {
    const body = {
      deviceId,
      operations: operations.map(
        ({ operationUuid, operationType, entityType, entityId, payload, clientTimestamp }) => ({
          operationUuid,
          operationType,
          entityType,
          entityId,
          payload,
          clientTimestamp,
        }),
      ),
    };
    return this.http.post<readonly SyncAcknowledgment[]>(`${this.baseUrl}/${API_PATHS.syncPush}`, body, {
      context: silentContext(),
    });
  }

  pull(cursor: string | null): Observable<SyncChanges> {
    return this.http.get<SyncChanges>(`${this.baseUrl}/${API_PATHS.syncPull}`, {
      params: cursor ? { cursor } : {},
      context: silentContext(),
    });
  }
}
