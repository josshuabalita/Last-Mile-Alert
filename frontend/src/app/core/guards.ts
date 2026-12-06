import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

export const requireUser: CanActivateFn = () => {
  return inject(Session).isSignedIn() || inject(Router).createUrlTree(['/signup']);
};
