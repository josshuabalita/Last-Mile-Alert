import { parseCap } from '../../../src/sources/cap/cap-parser';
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

  it('keeps the centre of a circle', () => {
    expect(read({ area: '<circle>52.9,-118.1 5.0</circle>' })?.area).toEqual({
      type: 'GeometryCollection',
      geometries: [{ type: 'Point', coordinates: [-118.1, 52.9] }],
    });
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
