import {
  HttpContext,
  HttpContextToken,
  HttpErrorResponse,
  HttpResponse,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, finalize, map, retry, switchMap, throwError, timer } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { APP_CONFIG, HEADERS, REQUEST_TIMEOUT_MS } from '../configuration';
import { isSessionRefusal, toAppError } from './app-error';
import { LanguageService } from '../localization';
import { LoadingService } from './loading.service';
import { fromServer, toServer } from './wire-format';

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

/** The backend words the errors of each form field in this language. */
export const languageInterceptor: HttpInterceptorFn = (request, next) =>
  next(request.clone({ setHeaders: { 'Accept-Language': inject(LanguageService).current } }));

export const timeoutInterceptor: HttpInterceptorFn = (request, next) =>
  next(request.timeout ? request : request.clone({ timeout: REQUEST_TIMEOUT_MS }));

/** Every request and answer of our API goes through here, so no other code knows the raw format. */
export const wireFormatInterceptor: HttpInterceptorFn = (request, next) => {
  const { apiBaseUrl, serverUtcOffset } = inject(APP_CONFIG);
  if (!request.url.startsWith(`${apiBaseUrl}/`)) {
    return next(request);
  }
  return next(request.clone({ body: toServer(request.body, serverUtcOffset) })).pipe(
    map((event) =>
      event instanceof HttpResponse ? event.clone({ body: fromServer(event.body, serverUtcOffset) }) : event,
    ),
  );
};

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
      if (!isSessionRefusal(error)) {
        return throwError(() => error);
      }
      // One refresh, one replay: a second refusal surfaces instead of looping.
      return auth
        .refreshAfter(token)
        .pipe(switchMap(({ accessToken }) => next(withToken(request, accessToken))));
    }),
  );
};

/** Reads only: the backend has no idempotency key, so repeating a write could apply it twice. */
export const retryInterceptor: HttpInterceptorFn = (request, next) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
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
  languageInterceptor,
  timeoutInterceptor,
  wireFormatInterceptor,
  authInterceptor,
  retryInterceptor,
];

function withToken(request: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}
