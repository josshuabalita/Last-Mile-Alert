import { HttpErrorResponse } from '@angular/common/http';

/** True when the backend says the user or alert does not exist. */
export function isNotFound(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

/** A message for the user, following the API guide's advice for each status. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again.';
  }
  if (error.status === 0) {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  if (error.status === 400) {
    const message: unknown = error.error?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string' && message) return message;
    return 'Some of the information is not valid.';
  }
  if (error.status === 404) {
    return 'That could not be found.';
  }
  return 'Something went wrong on the server. Please try again.';
}