import type { Geometry } from 'geojson';
import type { Alert } from '../../../src/alerts/alert';
import { RelevanceFilter } from '../../../src/relevance/relevance-filter.service';
import { InMemoryUserStore } from '../../../src/users/in-memory-user-store';
import type { Preference } from '../../../src/users/user';

// A user in Jasper who wants moderate or worse wildfires within 50 km.
const preference: Preference = {
  location: { type: 'Point', coordinates: [-118.08, 52.87] },
  radiusKm: 50,
  minSeverity: 'Moderate',
  alertTypes: ['wildfire'],
};

const square = [
  [
    [-118.2, 52.8],
    [-118.0, 52.8],
    [-118.0, 53.0],
    [-118.2, 53.0],
    [-118.2, 52.8],
  ],
];

const nearby = {
  type: 'wildfire',
  severity: 'Severe',
  area: { type: 'Point', coordinates: [-118.0, 52.9] },
} as Alert;

describe('RelevanceFilter', () => {
  const users = new InMemoryUserStore();
  const filter = new RelevanceFilter(users);

  it('accepts a nearby, serious alert of a chosen type', () => {
    expect(filter.isRelevant(nearby, preference)).toBe(true);
  });

  it.each<[string, Partial<Alert>]>([
    ['another type', { type: 'earthquake' }],
    ['too minor', { severity: 'Minor' }],
    ['unknown severity', { severity: 'Unknown' }],
    ['too far', { area: { type: 'Point', coordinates: [-114, 51] } }],
    ['no location', { area: { type: 'Polygon', coordinates: [] } }],
  ])('rejects an alert that is %s', (_, change) => {
    expect(filter.isRelevant({ ...nearby, ...change }, preference)).toBe(false);
  });

  it('ignores type and severity for a mandatory alert', () => {
    const alert: Alert = {
      ...nearby,
      type: 'amber',
      severity: 'Minor',
      mandatory: true,
    };

    expect(filter.isRelevant(alert, preference)).toBe(true);
  });

  it('does not send a mandatory alert to someone far away', () => {
    const alert: Alert = {
      ...nearby,
      area: { type: 'Point', coordinates: [-114, 51] },
      mandatory: true,
    };

    expect(filter.isRelevant(alert, preference)).toBe(false);
  });

  it('accepts all types when none are chosen', () => {
    const alert = { ...nearby, type: 'flood' };

    expect(filter.isRelevant(alert, { ...preference, alertTypes: [] })).toBe(
      true,
    );
  });

  it('accepts unknown severity when the minimum is Minor', () => {
    const alert: Alert = { ...nearby, severity: 'Unknown' };

    expect(
      filter.isRelevant(alert, { ...preference, minSeverity: 'Minor' }),
    ).toBe(true);
  });

  it.each<[string, Geometry]>([
    ['polygon', { type: 'Polygon', coordinates: square }],
    ['multipolygon', { type: 'MultiPolygon', coordinates: [square] }],
    [
      'collection',
      {
        type: 'GeometryCollection',
        geometries: [{ type: 'Polygon', coordinates: square }],
      },
    ],
  ])('matches a user inside or near a %s', (_, area) => {
    const alert = { ...nearby, area };
    const at = (longitude: number): Preference => ({
      ...preference,
      radiusKm: 10,
      location: { type: 'Point', coordinates: [longitude, 52.9] },
    });

    expect(filter.isRelevant(alert, at(-118.1))).toBe(true); // inside
    expect(filter.isRelevant(alert, at(-117.9))).toBe(true); // 7 km away
    expect(filter.isRelevant(alert, at(-117.7))).toBe(false); // 20 km away
  });

  it('returns only the matching users', async () => {
    await users.save({ id: 'match', preference });
    await users.save({
      id: 'other',
      preference: { ...preference, alertTypes: ['flood'] },
    });

    const matched = await filter.matchUsers(nearby);

    expect(matched.map((user) => user.id)).toEqual(['match']);
  });
});
