import type { Point } from 'geojson';
import type { Severity } from '../alerts/alert';

export type MinSeverity = Exclude<Severity, 'Unknown'>;

export interface Preference {
  location: Point;
  radiusKm: number;
  minSeverity: MinSeverity;
  /** An empty list means all types. */
  alertTypes: string[];
}

export interface Contact {
  email?: string;
  phone?: string;
  pushSubscription?: { endpoint: string; [key: string]: unknown };
}

/** The same address or number, however it was typed. */
export function contactKey(email?: string, phone?: string): string {
  return email ? email.toLowerCase() : (phone ?? '').replace(/\D/g, '');
}

export interface User extends Contact {
  id: string;
  preference: Preference;
}
