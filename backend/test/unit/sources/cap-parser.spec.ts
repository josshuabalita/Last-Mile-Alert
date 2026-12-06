import { distance } from '@turf/turf';
import type { MultiPolygon } from 'geojson';
import type { Alert } from '../../../src/alerts/alert';
import { RelevanceFilter } from '../../../src/relevance/relevance-filter.service';
import { parseCap } from '../../../src/sources/cap/cap-parser';
import { InMemoryUserStore } from '../../../src/users/in-memory-user-store';
import { capXml } from '../../fixtures/cap';

const read = (change?: Record<string, string>) =>
  parseCap(capXml(change), 'Feed');

describe('parseCap', () => {
  it('reads the English part of an alert', () => {
    expect(read()).toEqual({
      externalId: 'urn:oid:1',
      source: 'Test Agency',
      hazard: 'wild fire',
      type: 'wildfire',
      severity: 'Severe',
      area: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [-118.2, 52.8],
              [-118, 52.8],
              [-118, 53],
              [-118.2, 52.8],
            ],
          ],
        ],
      },
      areaName: 'Town',
      message: 'Wildfire near town\nSmoke & flames west of town.',
      guidance: 'Leave now.',
      issuedAt: '2026-11-30T12:00:00-00:00',
      expiresAt: '2999-01-01T00:00:00-00:00',
      replaces: [],
      cancelled: false,
    });
  });

  it.each<Record<string, string>>([
    { status: 'Test' },
    { scope: 'Private' },
    { msgType: 'Ack' },
  ])('ignores %o', (change) => {
    expect(read(change)).toBeUndefined();
  });

  it.each<Record<string, string>>([
    { msgType: 'Cancel' },
    { responseType: 'AllClear' },
    { expires: '2020-01-01T00:00:00-00:00' },
  ])('marks %o as ended', (change) => {
    expect(read(change)?.cancelled).toBe(true);
  });

  it.each([
    ['layer:SOREM:1.0:Broadcast_Immediately', 'Yes', true],
    ['layer:SOREM:2.0:WirelessImmediate', 'yes', true],
    ['layer:SOREM:1.0:Broadcast_Immediately', 'No', undefined],
  ])('reads %s = %s', (name, value, mandatory) => {
    const flag = `<parameter><valueName>${name}</valueName><value>${value}</value></parameter>`;
    const xml = capXml().replace('<senderName>', `${flag}<senderName>`);

    expect(parseCap(xml, 'Feed')?.mandatory).toBe(mandatory);
  });

  it('names the type after the event when the code is "other"', () => {
    const xml = capXml().replace('<value>wildFire<', '<value>other<');

    expect(parseCap(xml, 'Feed')?.type).toBe('wild fire');
  });

  it('lists the alerts it replaces', () => {
    const references = 'a@x.ca,urn:oid:7,2026 a@x.ca,urn:oid:8,2026';

    expect(read({ msgType: 'Update', references })?.replaces).toEqual([
      'urn:oid:7',
      'urn:oid:8',
    ]);
  });

  it('turns a circle into a polygon with its radius', () => {
    const area = read({ area: '<circle>52.9,-118.1 5.0</circle>' })!.area;

    expect(area.type).toBe('MultiPolygon');
    const [[ring]] = (area as MultiPolygon).coordinates;
    for (const point of ring) {
      expect(distance([-118.1, 52.9], point)).toBeCloseTo(5, 1);
    }
  });

  it('keeps a circle without a radius as a point', () => {
    expect(read({ area: '<circle>52.9,-118.1 0</circle>' })?.area).toEqual({
      type: 'GeometryCollection',
      geometries: [{ type: 'Point', coordinates: [-118.1, 52.9] }],
    });
  });

  it('matches a user inside a large circle, far from its centre', () => {
    const alert = read({ area: '<circle>52.9,-118.1 200</circle>' })!;
    const filter = new RelevanceFilter(new InMemoryUserStore());
    const at = (latitude: number) =>
      filter.isRelevant(alert as unknown as Alert, {
        location: { type: 'Point', coordinates: [-118.1, latitude] },
        radiusKm: 10,
        minSeverity: 'Minor',
        alertTypes: [],
      });

    expect(at(54.4)).toBe(true); // 167 km from the centre
    expect(at(55.4)).toBe(false); // 278 km
  });

  it('leaves the area empty when it cannot be read', () => {
    expect(read({ area: '<polygon>bad data</polygon>' })?.area).toEqual({
      type: 'GeometryCollection',
      geometries: [],
    });
  });

  it('uses Unknown for an unusual severity', () => {
    expect(read({ severity: 'Huge' })?.severity).toBe('Unknown');
  });

  it('rejects other documents', () => {
    expect(() => parseCap('<html></html>', 'Feed')).toThrow('Not a CAP alert');
  });
});
