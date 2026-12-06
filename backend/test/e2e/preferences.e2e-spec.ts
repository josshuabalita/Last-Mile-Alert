import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { Normalizer } from '../../src/alerts/normalizer.service';
import { ClarityModel } from '../../src/quality/clarity-model';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';
import { UsgsAdapter } from '../../src/sources/usgs.adapter';

const feed = {
  features: [
    {
      id: 'us6000uei4',
      properties: { mag: 6.8, time: 1796045761024, type: 'earthquake' },
      geometry: { type: 'Point', coordinates: [-93.598, 16.475] },
    },
  ],
};

const preference = {
  location: { type: 'Point', coordinates: [-93.6, 16.5] },
  radiusKm: 100,
  minSeverity: 'Moderate',
  alertTypes: ['earthquake'],
};

describe('Preferences (e2e)', () => {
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

  let users = 0;

  async function createUser() {
    // Each email can only sign up once.
    const email = `user${++users}@example.com`;
    const response = await request(app.getHttpServer())
      .post('/users')
      .send({ email, preference })
      .expect(201);
    return (response.body as { id: string }).id;
  }

  it('shows only alerts that match the saved preferences', async () => {
    const id = await createUser();
    const server = app.getHttpServer();

    const matching = await request(server).get(`/users/${id}/alerts`);
    expect(matching.body).toHaveLength(1);

    await request(server)
      .put(`/users/${id}/preference`)
      .send({ ...preference, minSeverity: 'Extreme' })
      .expect(200);

    await request(server).get(`/users/${id}/alerts`).expect(200).expect([]);
  });

  it('returns the preference without contact details', async () => {
    const id = await createUser();

    await request(app.getHttpServer())
      .get(`/users/${id}/preference`)
      .expect(200)
      .expect(preference);
  });

  it('rejects invalid data', () => {
    return request(app.getHttpServer())
      .post('/users')
      .send({ email: 'user@example.com' })
      .expect(400);
  });

  it('returns 404 for an unknown user', () => {
    return request(app.getHttpServer())
      .get('/users/unknown/alerts')
      .expect(404);
  });
});
