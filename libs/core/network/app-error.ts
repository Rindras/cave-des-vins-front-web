import { HttpErrorResponse } from '@angular/common/http';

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
  readonly code?: string;
  readonly message?: string;
  readonly fieldErrors?: Record<string, string>;
}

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

function kindOf(status: number): AppErrorKind {
  switch (status) {
    case 0:
      return 'network';
    case 400:
    case 422:
      return 'validation';
    case 401:
      return 'authentication';
    case 403:
      return 'authorization';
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
  const kind = kindOf(error.status);
  const body = (typeof error.error === 'object' ? error.error : null) as ApiErrorBody | null;
  // Server failures can leak technical details, so only expected rejections show the API message.
  const message = kind === 'server' || kind === 'network' ? undefined : body?.message;
  return new AppError(kind, message ?? DEFAULT_MESSAGES[kind], body?.code, body?.fieldErrors);
}
