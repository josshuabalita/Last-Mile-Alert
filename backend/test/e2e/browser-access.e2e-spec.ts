import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';

const preference = {
  location: { type: 'Point', coordinates: [-112.83, 49.69] },
  radiusKm: 100,
  minSeverity: 'Minor',
  alertTypes: [],
};
const subscription = {
  endpoint: 'https://push.example.com/abc',
  keys: { p256dh: 'key', auth: 'secret' },
};

describe('Browser access (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.FRONTEND_URL = '';
    process.env.VAPID_PUBLIC_KEY = 'test-public-key';
    process.env.VAPID_PRIVATE_KEY = '';
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SOURCE_ADAPTERS)
      .useValue([])
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    delete process.env.FRONTEND_URL;
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
  });

  it('lets the frontend send changes from a browser', () => {
    return request(app.getHttpServer())
      .options('/users')
      .set('Origin', 'http://localhost:4200')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204)
      .expect('Access-Control-Allow-Origin', 'http://localhost:4200');
  });

  it('does not allow other websites', async () => {
    const response = await request(app.getHttpServer())
      .get('/alerts')
      .set('Origin', 'https://other.example.com');

    expect(response.headers['access-control-allow-origin']).not.toBe(
      'https://other.example.com',
    );
  });

  it('shares the public push key', () => {
    return request(app.getHttpServer())
      .get('/push/public-key')
      .expect(200)
      .expect({ publicKey: 'test-public-key' });
  });

  it('adds a push subscription to a user', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/users')
      .send({ phone: '+1 403 555 0100', preference })
      .expect(201);
    const { id } = created.body as { id: string };

    await request(server)
      .put(`/users/${id}/push-subscription`)
      .send(subscription)
      .expect(204);
    await request(server)
      .put(`/users/${id}/push-subscription`)
      .send({ endpoint: 'http://insecure.example.com' })
      .expect(400);
    await request(server)
      .put('/users/unknown/push-subscription')
      .send(subscription)
      .expect(404);
  });
});
