import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { Normalizer } from '../../src/alerts/normalizer.service';
import type { Alert } from '../../src/alerts/alert';
import { ClarityModel } from '../../src/quality/clarity-model';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';
import { UsgsAdapter } from '../../src/sources/usgs.adapter';

const feed = {
  features: [
    {
      id: 'us6000uei4',
      properties: {
        mag: 6.8,
        time: 1796045761024,
        type: 'earthquake',
        title: 'M 6.8 - 4 km ESE of Nueva Palestina, Mexico',
      },
      geometry: { type: 'Point', coordinates: [-93.598, 16.475, 138.61] },
    },
  ],
};

// Runs the whole backend with a fake feed and a fake Gemini.
describe('Alerts (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify(feed))),
      );
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SOURCE_ADAPTERS)
      .useValue([new UsgsAdapter()])
      .overrideProvider(ClarityModel)
      .useValue({
        review: () =>
          Promise.resolve({ problems: ['Unclear place'], hasGuidance: false }),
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

  it('lists an alert from the feed and returns it by id', async () => {
    const list = await request(app.getHttpServer()).get('/alerts').expect(200);
    const alerts = list.body as Alert[];

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      source: 'USGS',
      severity: 'Severe',
      qualityReport: {
        missing: ['guidance'],
        confusing: ['Unclear place'],
        usedGemini: true,
      },
    });

    await request(app.getHttpServer())
      .get(`/alerts/${alerts[0].id}`)
      .expect(200)
      .expect(alerts[0] as object);
  });

  it('returns 404 for an unknown alert', () => {
    return request(app.getHttpServer()).get('/alerts/unknown').expect(404);
  });
});
