import { HttpErrorResponse } from '@angular/common/http';
import { SERVER_MESSAGES } from './server-messages';

export type AppErrorKind =
  | 'validation'
  | 'authentication'
  | 'authorization'
  | 'conflict'
  | 'not-found'
  | 'network'
  | 'server'
  | 'synchronization';

export class AppError extends Error {
  constructor(
    readonly kind: AppErrorKind,
    message: string,
    readonly code?: string,
    readonly fieldErrors: Readonly<Record<string, string>> = {},
    /** What the backend wrote, in English: for details, never for display. */
    readonly serverMessage = '',
  ) {
    super(message);
    this.name = 'AppError';
  }

  /** The outcome is unknown or temporary, so repeating the same request is meaningful. */
  get transient(): boolean {
    return this.kind === 'network' || this.kind === 'server';
  }
}

interface ApiErrorBody {
  readonly error?: {
    readonly code?: string;
    readonly message?: string;
    /** Message of each refused field, for `VALIDATION_ERROR` only. */
    readonly details?: unknown;
  };
}

const VALIDATION_CODE = 'VALIDATION_ERROR';

const DEFAULT_MESSAGES: Record<AppErrorKind, string> = {
  validation: $localize`Some information is missing or incorrect. Please check the form.`,
  authentication: $localize`Your session has ended. Please sign in again.`,
  authorization: $localize`You are not allowed to do this. Contact a manager if you need access.`,
  conflict: $localize`This information was changed by someone else. Refresh and try again.`,
  'not-found': $localize`This record no longer exists.`,
  network: $localize`The server cannot be reached. Check the connection and try again.`,
  server: $localize`The server had a problem. Please try again in a moment.`,
  synchronization: $localize`Some work could not be synchronized. It is still saved on this device.`,
};

/** The answer to a file request is a `Blob`, even when there is nothing in it. */
const isEmptyBody = (body: unknown): boolean => !body || (body instanceof Blob && body.size === 0);

/** The backend refuses a missing or expired token with an empty 403; a real refusal has a body. */
export function isSessionRefusal(error: unknown): error is HttpErrorResponse {
  return (
    error instanceof HttpErrorResponse &&
    (error.status === 401 || (error.status === 403 && isEmptyBody(error.error)))
  );
}

function kindOf(status: number, body: unknown): AppErrorKind {
  switch (status) {
    case 0:
    // Answers of a proxy, or of the service worker (504) once the connection is lost: nobody knows
    // whether the backend received the request.
    case 502:
    case 503:
    case 504:
      return 'network';
    case 400:
    case 422:
      return 'validation';
    case 401:
      return 'authentication';
    case 403:
      return isEmptyBody(body) ? 'authentication' : 'authorization';
    case 404:
      return 'not-found';
    case 409:
      return 'conflict';
    default:
      return 'server';
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (!(error instanceof HttpErrorResponse)) {
    return new AppError('server', DEFAULT_MESSAGES.server);
  }
  const kind = kindOf(error.status, error.error);
  const body = (error.error as ApiErrorBody | null)?.error;
  // Server failures can leak technical details, so only expected rejections show the API message.
  const message =
    kind === 'server' || kind === 'network'
      ? undefined
      : (SERVER_MESSAGES[body?.code ?? ''] ?? body?.message);
  const invalid = body?.code === VALIDATION_CODE;
  return new AppError(
    kind,
    (invalid ? undefined : message) ?? DEFAULT_MESSAGES[kind],
    body?.code,
    invalid && typeof body.details === 'object' ? { ...body.details } : {},
    body?.message,
  );
}
