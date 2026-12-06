import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { FakeSmsChannel } from '../../src/delivery/channels/fake-sms.channel';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';

const preference = {
  location: { type: 'Point', coordinates: [-112.8, 49.7] },
  radiusKm: 50,
  minSeverity: 'Moderate',
  alertTypes: [],
};

describe('Signing in (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SOURCE_ADAPTERS)
      .useValue([])
      .compile();
    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(path).send(body);

  it('brings back the same account, then deletes it', async () => {
    const sms = app.get(FakeSmsChannel, { strict: false });
    const sendText = jest.spyOn(sms, 'sendText');
    const created = await post('/users', {
      phone: '+1 403 555 0111',
      preference,
    }).expect(201);
    const { id } = created.body as { id: string };

    // The same number cannot sign up twice, however it is typed.
    await post('/users', { phone: '+1 (403) 555-0111', preference }).expect(
      409,
    );

    await post('/sign-in/code', { phone: '+14035550111' }).expect(204);
    const code = /\d{6}/.exec(sendText.mock.calls[0][1])![0];
    await post('/sign-in', { phone: '+14035550111', code: 'nope' }).expect(401);
    const signedIn = await post('/sign-in', {
      phone: '+14035550111',
      code,
    }).expect(200);
    expect(signedIn.body).toMatchObject({ id });

    await request(app.getHttpServer()).delete(`/users/${id}`).expect(204);
    await post('/sign-in/code', { phone: '+14035550111' }).expect(404);
  });
});
