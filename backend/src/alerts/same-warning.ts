import { isDeepStrictEqual } from 'node:util';
import type { Alert } from './alert';

/** True if a reader would see nothing new. */
export function isSameWarning(first: Alert, second: Alert): boolean {
  return isDeepStrictEqual(content(first), content(second));
}

function content({ hazard, severity, area, message, guidance }: Alert) {
  return { hazard, severity, area, message, guidance };
}
