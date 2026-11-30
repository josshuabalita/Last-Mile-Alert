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
  message: string;
  guidance: string;
  issuedAt: string | number;
}

export interface SourceAdapter {
  readonly name: string;
  fetch(): Promise<RawAlert[]>;
}

/** Injection token for the list of all adapters. */
export const SOURCE_ADAPTERS = Symbol('SOURCE_ADAPTERS');
