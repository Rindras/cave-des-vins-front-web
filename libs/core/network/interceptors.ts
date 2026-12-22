import {
  HttpContext,
  HttpContextToken,
  HttpErrorResponse,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, finalize, retry, switchMap, throwError, timer } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { APP_CONFIG, HEADERS } from '../configuration';
import { toAppError } from './app-error';
import { LoadingService } from './loading.service';

/** Requests that must not carry or refresh a token (login, refresh itself). */
export const ANONYMOUS = new HttpContextToken(() => false);
/** Background requests that must not show the global progress bar. */
export const SILENT = new HttpContextToken(() => false);

export const anonymousContext = () => new HttpContext().set(ANONYMOUS, true);
export const silentContext = () => new HttpContext().set(SILENT, true);

const RETRYABLE_STATUS = new Set([0, 502, 503, 504]);
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 400;

export const correlationInterceptor: HttpInterceptorFn = (request, next) =>
  next(request.clone({ setHeaders: { [HEADERS.correlationId]: crypto.randomUUID() } }));

export const loadingInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.context.get(SILENT)) {
    return next(request);
  }
  const loading = inject(LoadingService);
  loading.start();
  return next(request).pipe(finalize(() => loading.stop()));
};

export const errorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(catchError((error: unknown) => throwError(() => toAppError(error))));

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const { apiBaseUrl } = inject(APP_CONFIG);
  // Never send the token anywhere but to our own API.
  if (request.context.get(ANONYMOUS) || !request.url.startsWith(`${apiBaseUrl}/`)) {
    return next(request);
  }
  const auth = inject(AuthService);
  const token = auth.accessToken();
  return next(withToken(request, token)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      // One refresh, one replay: a second 401 surfaces instead of looping.
      return auth.refreshAfter(token).pipe(switchMap((fresh) => next(withToken(request, fresh))));
    }),
  );
};

export const retryInterceptor: HttpInterceptorFn = (request, next) => {
  const repeatable = ['GET', 'HEAD'].includes(request.method) || request.headers.has(HEADERS.idempotencyKey);
  if (!repeatable) {
    return next(request);
  }
  return next(request).pipe(
    retry({
      count: MAX_RETRIES,
      delay: (error: unknown, attempt) =>
        error instanceof HttpErrorResponse && RETRYABLE_STATUS.has(error.status)
          ? timer(RETRY_DELAY_MS * 2 ** (attempt - 1))
          : throwError(() => error),
    }),
  );
};

/** Outermost first: errors are normalized only after refresh and retry had their chance. */
export const API_INTERCEPTORS: HttpInterceptorFn[] = [
  loadingInterceptor,
  errorInterceptor,
  correlationInterceptor,
  authInterceptor,
  retryInterceptor,
];

function withToken(request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}
