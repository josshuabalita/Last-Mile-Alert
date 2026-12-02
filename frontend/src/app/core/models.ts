/** Shapes of the data the backend API sends and receives (see the API guide). */

export type Severity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
export type MinSeverity = Exclude<Severity, 'Unknown'>;

export const MIN_SEVERITIES: MinSeverity[] = ['Minor', 'Moderate', 'Severe', 'Extreme'];

/** Coordinates are longitude first, then latitude. */
export interface Point {
  type: 'Point';
  coordinates: [number, number];
}

/** A GeoJSON shape. Only Polygon and MultiPolygon are drawn. */
export interface Area {
  type: string;
  coordinates?: unknown;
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
  message: string;
  guidance: string;
  issuedAt: string;
  /** Optional. */
  expiresAt?: string;
  /** Arrives shortly after the alert, so it can be missing. */
  qualityReport?: QualityReport;
}

export interface Preference {
  location: Point;
  radiusKm: number;
  minSeverity: MinSeverity;
  /** An empty list means all types. */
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