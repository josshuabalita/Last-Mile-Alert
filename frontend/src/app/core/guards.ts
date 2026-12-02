import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

/** Pages that need a user ID send new visitors to sign up. */
export const requireUser: CanActivateFn = () => {
  return inject(Session).isSignedIn() || inject(Router).createUrlTree(['/signup']);
};