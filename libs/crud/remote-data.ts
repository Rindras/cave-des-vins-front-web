import { type Signal, computed, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { toAppError } from '@cave/core';
import type { Observable } from 'rxjs';

export interface RemoteData<T> {
  /** Latest value received; kept while newer data loads, so the screen does not flicker. */
  readonly value: Signal<T | undefined>;
  readonly error: Signal<string | null>;
  readonly loading: Signal<boolean>;
  reload(): void;
}

/** Loads backend data whenever `params` change. Call from an injection context. */
export function remoteData<T, P>(params: () => P, load: (params: P) => Observable<T>): RemoteData<T> {
  const resource = rxResource({
    // Wrapped, because a bare `undefined` parameter would keep the resource idle.
    params: () => ({ value: params() }),
    stream: ({ params: { value } }) => load(value),
  });
  return {
    value: linkedSignal<T | undefined, T | undefined>({
      source: () => (resource.hasValue() ? resource.value() : undefined),
      computation: (value, previous) => value ?? previous?.value,
    }).asReadonly(),
    error: computed(() => {
      const error = resource.error();
      // Resources wrap non-Error values; the original one is in `cause`.
      return error ? toAppError(error.cause ?? error).message : null;
    }),
    loading: resource.isLoading,
    reload: () => void resource.reload(),
  };
}
