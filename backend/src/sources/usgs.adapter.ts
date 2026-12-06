import { Injectable } from '@nestjs/common';
import type { Severity } from '../alerts/alert';
import type { RawAlert, SourceAdapter } from './source-adapter';

const FEED_URL =
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson';
const TIMEOUT_MS = 10_000;

/** The parts of a USGS feed entry that we use. */
interface UsgsFeature {
  id?: string;
  properties?: {
    mag?: number | null;
    time?: number;
    type?: string;
    title?: string | null;
    place?: string | null;
  };
  geometry?: { coordinates?: number[] } | null;
}

@Injectable()
export class UsgsAdapter implements SourceAdapter {
  readonly name = 'USGS';

  async fetch(): Promise<RawAlert[]> {
    const response = await fetch(FEED_URL, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`USGS request failed with status ${response.status}`);
    }

    const body = (await response.json()) as { features?: unknown };
    if (!Array.isArray(body.features)) {
      throw new Error('USGS response has no features list');
    }
    return (body.features as (UsgsFeature | null)[]).flatMap((feature) =>
      this.toRawAlert(feature),
    );
  }

  /** Returns nothing for incomplete entries and non-earthquakes. */
  private toRawAlert(feature: UsgsFeature | null): RawAlert[] {
    const { id, properties, geometry } = feature ?? {};
    const [longitude, latitude] = geometry?.coordinates ?? [];

    if (
      !id ||
      properties?.type !== 'earthquake' ||
      typeof properties.time !== 'number' ||
      typeof longitude !== 'number' ||
      typeof latitude !== 'number'
    ) {
      return [];
    }

    return [
      {
        externalId: id,
        source: this.name,
        hazard: 'Earthquake',
        type: 'earthquake',
        severity: severityFor(properties.mag),
        area: { type: 'Point', coordinates: [longitude, latitude] },
        areaName: properties.place ?? undefined,
        message: properties.title ?? 'Earthquake reported',
        guidance: '', // USGS gives no guidance
        issuedAt: properties.time,
      },
    ];
  }
}

/** Our own mapping from magnitude to severity. */
function severityFor(magnitude: number | null | undefined): Severity {
  if (typeof magnitude !== 'number') return 'Unknown';
  if (magnitude >= 7) return 'Extreme';
  if (magnitude >= 6) return 'Severe';
  if (magnitude >= 5) return 'Moderate';
  return 'Minor';
}
