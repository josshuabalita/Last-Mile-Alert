import { HttpErrorResponse } from '@angular/common/http';

export function isNotFound(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again.';
  }
  if (error.status === 0 || error.status === 504) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  if ([400, 401, 409, 429, 503].includes(error.status)) {
    const message: unknown = error.error?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string' && message) return message;
    if (error.status === 400) return 'Some of the information is not valid.';
  }
  if (error.status === 404) {
    return 'That could not be found.';
  }
  return 'Something went wrong on the server. Please try again.';
}
