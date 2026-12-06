import { Routes } from '@angular/router';
import { AlertList } from './alerts/alert-list';
import { requireUser } from './core/guards';
import { Preferences } from './preferences/preferences';
import { Signin } from './signin/signin';
import { Signup } from './signup/signup';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'alerts' },
  { path: 'signup', component: Signup, title: 'Sign up - Last Mile Alert' },
  { path: 'signin', component: Signin, title: 'Sign in - Last Mile Alert' },
  {
    path: 'alerts',
    component: AlertList,
    canActivate: [requireUser],
    title: 'Alerts - Last Mile Alert',
  },
  {
    path: 'alerts/:id',
    loadComponent: () => import('./alerts/alert-details').then((m) => m.AlertDetails),
    canActivate: [requireUser],
    title: 'Alert details - Last Mile Alert',
  },
  {
    path: 'preferences',
    component: Preferences,
    canActivate: [requireUser],
    title: 'Preferences - Last Mile Alert',
  },
  { path: '**', redirectTo: 'alerts' },
];
