import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { Normalizer } from '../../src/alerts/normalizer.service';
import type { DeliveryAttempt } from '../../src/delivery/delivery-attempt';
import { DELIVERY_OPTIONS } from '../../src/delivery/delivery-options';
import { ClarityModel } from '../../src/quality/clarity-model';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';
import { UsgsAdapter } from '../../src/sources/usgs.adapter';

const quake = {
  id: 'us6000uei4',
  properties: { mag: 6.8, time: 1796045761024, type: 'earthquake' },
  geometry: { type: 'Point', coordinates: [-93.598, 16.475] },
};

// From a new feed alert to a delivery, with web push and email failing.
describe('Delivery (e2e)', () => {
  let app: INestApplication<App>;
  let features: object[] = [];

  beforeAll(async () => {
    process.env.SIMULATE_FAILED_CHANNELS = 'web-push,email';
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ features }))),
      );
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SOURCE_ADAPTERS)
      .useValue([new UsgsAdapter()])
      .overrideProvider(ClarityModel)
      .useValue({
        review: () => Promise.resolve({ problems: [], hasGuidance: false }),
      })
      .overrideProvider(DELIVERY_OPTIONS)
      .useValue({ retryDelayMs: 0 })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
    delete process.env.SIMULATE_FAILED_CHANNELS;
  });

  it('falls back to SMS and records every attempt', async () => {
    const server = app.getHttpServer();
    const normalizer = app.get(Normalizer, { strict: false });
    await normalizer.ingest(); // the first run finds nothing

    const created = await request(server)
      .post('/users')
      .send({
        email: 'user@example.com',
        phone: '+1 403 555 0100',
        preference: {
          location: { type: 'Point', coordinates: [-93.6, 16.5] },
          radiusKm: 100,
          minSeverity: 'Moderate',
          alertTypes: [],
        },
      })
      .expect(201);
    const { id } = created.body as { id: string };

    features = [quake];
    await normalizer.ingest();

    // Delivery runs in the background, so wait for it to finish.
    let attempts: DeliveryAttempt[] = [];
    for (let i = 0; i < 100 && attempts.at(-1)?.status !== 'sent'; i++) {
      await delay(20);
      const response = await request(server).get(`/users/${id}/deliveries`);
      attempts = response.body as DeliveryAttempt[];
    }

    expect(attempts.map((a) => `${a.channel} ${a.status}`)).toEqual([
      'email failed',
      'email failed',
      'email failed',
      'sms sent',
    ]);
  });
});
