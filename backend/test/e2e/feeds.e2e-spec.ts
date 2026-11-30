import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import type { Alert } from '../../src/alerts/alert';
import { Normalizer } from '../../src/alerts/normalizer.service';
import { ClarityModel } from '../../src/quality/clarity-model';
import { capXml } from '../fixtures/cap';

const ECCC = 'https://dd.weather.gc.ca/today/alerts/cap/';
const NAAD = 'https://rss.naad-adna.pelmorex.com/';
const NAAD_FILE = 'https://capcp1.naad-adna.pelmorex.com/shared.xml';
const AEA = 'https://emergencyalert.alberta.ca/aeapublic/';

const atom = (...links: string[]) =>
  `<feed xmlns="http://www.w3.org/2005/Atom">${links
    .map((href) => `<entry><link href="${href}"/></entry>`)
    .join('')}</feed>`;

// All four feeds. NAAD repeats the Environment Canada alert.
const pages: Record<string, string> = {
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson':
    JSON.stringify({
      features: [
        {
          id: 'us1',
          properties: { mag: 3, time: 1796045761024, type: 'earthquake' },
          geometry: { coordinates: [-118, 52.9] },
        },
      ],
    }),
  [ECCC]: '<a href="20261130/">day</a>',
  [`${ECCC}20261130/`]: '<a href="CWWG/">office</a>',
  [`${ECCC}20261130/CWWG/`]: '<a href="12/">hour</a>',
  [`${ECCC}20261130/CWWG/12/`]: '<a href="shared.cap">file</a>',
  [`${ECCC}20261130/CWWG/12/shared.cap`]: capXml({ identifier: 'shared' }),
  [NAAD]: atom(NAAD_FILE),
  [NAAD_FILE]: capXml({ identifier: 'shared' }),
  [`${AEA}feed.atom`]: atom(`${AEA}one.cap`),
  [`${AEA}one.cap`]: capXml({ identifier: 'alberta' }),
};

describe('All feeds (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    jest.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const body = pages[url as string];
      return Promise.resolve(
        new Response(body, { status: body === undefined ? 404 : 200 }),
      );
    });
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ClarityModel)
      .useValue({
        review: () => Promise.resolve({ problems: [], hasGuidance: false }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    await app.get(Normalizer, { strict: false }).ingest();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it('combines the feeds and removes the duplicate', async () => {
    const response = await request(app.getHttpServer())
      .get('/alerts')
      .expect(200);
    const ids = (response.body as Alert[]).map((a) => a.externalId);

    expect(ids.sort()).toEqual(['alberta', 'shared', 'us1']);
  });
});
