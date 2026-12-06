import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE } from './config';
import type { Alert, Contact, DeliveryAttempt, Preference, SignUpBody } from './models';

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly base = API_BASE;

  alerts() {
    return this.http.get<Alert[]>(`${this.base}/alerts`, { observe: 'response' });
  }

  alert(id: string) {
    return this.http.get<Alert>(`${this.base}/alerts/${encodeURIComponent(id)}`);
  }

  userAlerts(userId: string) {
    return this.http.get<Alert[]>(`${this.base}/users/${encodeURIComponent(userId)}/alerts`, {
      observe: 'response',
    });
  }

  signUp(body: SignUpBody) {
    return this.http.post<{ id: string }>(`${this.base}/users`, body);
  }

  requestCode(contact: Contact) {
    return this.http.post<void>(`${this.base}/sign-in/code`, contact);
  }

  signIn(contact: Contact, code: string) {
    return this.http.post<{ id: string } & Contact>(`${this.base}/sign-in`, { ...contact, code });
  }

  deleteAccount(userId: string) {
    return this.http.delete<void>(`${this.base}/users/${encodeURIComponent(userId)}`);
  }

  preference(userId: string) {
    return this.http.get<Preference>(`${this.base}/users/${encodeURIComponent(userId)}/preference`);
  }

  savePreference(userId: string, preference: Preference) {
    return this.http.put<Preference>(
      `${this.base}/users/${encodeURIComponent(userId)}/preference`,
      preference,
    );
  }

  deliveries(userId: string) {
    return this.http.get<DeliveryAttempt[]>(
      `${this.base}/users/${encodeURIComponent(userId)}/deliveries`,
    );
  }

  pushPublicKey() {
    return this.http.get<{ publicKey: string }>(`${this.base}/push/public-key`);
  }

  savePushSubscription(userId: string, subscription: PushSubscriptionJSON) {
    return this.http.put<void>(
      `${this.base}/users/${encodeURIComponent(userId)}/push-subscription`,
      subscription,
    );
  }
}
