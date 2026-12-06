import { UsgsAdapter } from '../../../src/sources/usgs.adapter';

// Shortened from a real USGS feed entry.
const quake = {
  id: 'us6000uee5',
  properties: {
    mag: 7.4,
    time: 1796008061480,
    type: 'earthquake',
    title: 'M 7.4 - 295 km ESE of Attu Station, Alaska',
    place: '295 km ESE of Attu Station, Alaska',
  },
  geometry: { type: 'Point', coordinates: [177.1494, 51.7693, 10] },
};

function mockFeed(body: unknown, status = 200) {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe('UsgsAdapter', () => {
  const adapter = new UsgsAdapter();

  afterEach(() => jest.restoreAllMocks());

  it('reads an earthquake from the feed', async () => {
    mockFeed({ features: [quake] });

    await expect(adapter.fetch()).resolves.toEqual([
      {
        externalId: 'us6000uee5',
        source: 'USGS',
        hazard: 'Earthquake',
        type: 'earthquake',
        severity: 'Extreme',
        area: { type: 'Point', coordinates: [177.1494, 51.7693] },
        areaName: '295 km ESE of Attu Station, Alaska',
        message: 'M 7.4 - 295 km ESE of Attu Station, Alaska',
        guidance: '',
        issuedAt: 1796008061480,
      },
    ]);
  });

  it.each([
    [7, 'Extreme'],
    [6, 'Severe'],
    [5, 'Moderate'],
    [4.9, 'Minor'],
    [null, 'Unknown'],
  ])('gives magnitude %s the severity %s', async (mag, severity) => {
    mockFeed({
      features: [{ ...quake, properties: { ...quake.properties, mag } }],
    });

    const [alert] = await adapter.fetch();

    expect(alert.severity).toBe(severity);
  });

  it('skips incomplete entries and non-earthquakes', async () => {
    mockFeed({
      features: [
        null,
        { ...quake, id: undefined },
        { ...quake, geometry: null },
        { ...quake, properties: { ...quake.properties, time: undefined } },
        {
          ...quake,
          properties: { ...quake.properties, type: 'quarry blast' },
        },
      ],
    });

    await expect(adapter.fetch()).resolves.toEqual([]);
  });

  it('fails when the server returns an error', async () => {
    mockFeed({}, 503);

    await expect(adapter.fetch()).rejects.toThrow('503');
  });

  it('fails when the response has no features', async () => {
    mockFeed({});

    await expect(adapter.fetch()).rejects.toThrow('no features');
  });
});
