import type { Geometry } from 'geojson';
import type { QualityReport } from '../quality/quality-report';

export type Severity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';

/** The common format for alerts from every source. */
export interface Alert {
  id: string;
  externalId: string;
  source: string;
  hazard: string;
  type: string;
  severity: Severity;
  area: Geometry;
  /** The area in words, such as a town or county. */
  areaName?: string;
  message: string;
  guidance: string;
  issuedAt: Date;
  expiresAt?: Date;
  /** Officials flagged it for everyone in the area. */
  mandatory?: boolean;
  qualityReport?: QualityReport;
}
