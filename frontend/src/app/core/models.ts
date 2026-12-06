export type Severity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
export type MinSeverity = Exclude<Severity, 'Unknown'>;

export const MIN_SEVERITIES: MinSeverity[] = ['Minor', 'Moderate', 'Severe', 'Extreme'];

export interface Point {
  type: 'Point';
  coordinates: [number, number];
}

export interface Area {
  type: string;
  coordinates?: unknown;
  geometries?: Area[];
}

export interface QualityReport {
  missing: string[];
  confusing: string[];
  usedGemini: boolean;
}

export interface Alert {
  id: string;
  externalId: string;
  source: string;
  hazard: string;
  type: string;
  severity: Severity;
  area: Area;
  areaName?: string;
  message: string;
  guidance: string;
  issuedAt: string;
  expiresAt?: string;
  mandatory?: boolean;
  qualityReport?: QualityReport;
}

export interface Preference {
  location: Point;
  radiusKm: number;
  minSeverity: MinSeverity;
  alertTypes: string[];
}

export interface SignUpBody {
  email?: string;
  phone?: string;
  preference: Preference;
}

export type Channel = 'web-push' | 'email' | 'sms';

export interface DeliveryAttempt {
  alertId: string;
  userId: string;
  channel: Channel;
  status: 'sent' | 'failed';
  attemptedAt: string;
  error?: string;
}

export interface Contact {
  email?: string;
  phone?: string;
}
