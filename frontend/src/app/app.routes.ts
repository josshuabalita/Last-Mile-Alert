import { Routes } from '@angular/router';
import { AlertDetails } from './alerts/alert-details';
import { AlertList } from './alerts/alert-list';
import { requireUser } from './core/guards';
import { Deliveries } from './deliveries/deliveries';
import { Preferences } from './preferences/preferences';
import { Signup } from './signup/signup';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'alerts' },
  { path: 'signup', component: Signup, title: 'Sign up - Last Mile Alert' },
  {
    path: 'alerts',
    component: AlertList,
    canActivate: [requireUser],
    title: 'Alerts - Last Mile Alert',
  },
  {
    path: 'alerts/:id',
    component: AlertDetails,
    canActivate: [requireUser],
    title: 'Alert details - Last Mile Alert',
  },
  {
    path: 'preferences',
    component: Preferences,
    canActivate: [requireUser],
    title: 'Preferences - Last Mile Alert',
  },
  {
    path: 'deliveries',
    component: Deliveries,
    canActivate: [requireUser],
    title: 'Delivery history - Last Mile Alert',
  },
  { path: '**', redirectTo: 'alerts' },
];