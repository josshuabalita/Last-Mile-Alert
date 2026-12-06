import { Injectable } from '@nestjs/common';
import {
  booleanPointInPolygon,
  distance,
  pointToPolygonDistance,
} from '@turf/turf';
import type { Geometry, Point } from 'geojson';
import type { Alert, Severity } from '../alerts/alert';
import type { Preference, User } from '../users/user';
import { UserStore } from '../users/user-store';

const RANK: Record<Severity, number> = {
  Unknown: 1, // treated like Minor
  Minor: 1,
  Moderate: 2,
  Severe: 3,
  Extreme: 4,
};

@Injectable()
export class RelevanceFilter {
  constructor(private readonly users: UserStore) {}

  async matchUsers(alert: Alert): Promise<User[]> {
    const users = await this.users.findAll();
    return users.filter((user) => this.isRelevant(alert, user.preference));
  }

  /**
   * Type, severity and location must all match.
   * Mandatory alerts only need the location.
   */
  isRelevant(alert: Alert, preference: Preference): boolean {
    const { alertTypes, minSeverity, location, radiusKm } = preference;
    const wanted =
      alert.mandatory ||
      ((alertTypes.length === 0 || alertTypes.includes(alert.type)) &&
        RANK[alert.severity] >= RANK[minSeverity]);
    return wanted && isNear(location, alert.area, radiusKm);
  }
}

/** True if the point is inside the area or within the radius of it. */
function isNear(point: Point, area: Geometry, radiusKm: number): boolean {
  const options = { units: 'kilometers' } as const;
  switch (area.type) {
    case 'Point':
      return (
        area.coordinates.length > 0 &&
        distance(point, area, options) <= radiusKm
      );
    case 'Polygon':
    case 'MultiPolygon':
      return (
        area.coordinates.length > 0 &&
        (booleanPointInPolygon(point, area) ||
          pointToPolygonDistance(point, area, options) <= radiusKm)
      );
    case 'GeometryCollection':
      return area.geometries.some((part) => isNear(point, part, radiusKm));
    default:
      return false;
  }
}
