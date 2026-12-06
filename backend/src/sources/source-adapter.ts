import type { Geometry } from 'geojson';
import type { Severity } from '../alerts/alert';

/** An alert read from a feed, before normalizing. */
export interface RawAlert {
  externalId: string;
  source: string;
  hazard: string;
  type: string;
  severity: Severity;
  area: Geometry;
  areaName?: string;
  message: string;
  guidance: string;
  issuedAt: string | number;
  expiresAt?: string;
  mandatory?: boolean;
  /** IDs of older alerts that this one replaces. */
  replaces?: string[];
  /** True if the alert has ended. */
  cancelled?: boolean;
}

export interface SourceAdapter {
  readonly name: string;
  fetch(): Promise<RawAlert[]>;
}

/** Injection token for the list of all adapters. */
export const SOURCE_ADAPTERS = Symbol('SOURCE_ADAPTERS');
