import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import type { Alert } from '../../src/alerts/alert';
import { Normalizer } from '../../src/alerts/normalizer.service';
import { PostgresAlertStore } from '../../src/alerts/postgres-alert-store';
import { AppModule } from '../../src/app.module';
import { Database } from '../../src/database/database';
import type { DeliveryAttempt } from '../../src/delivery/delivery-attempt';
import { PostgresDeliveryLog } from '../../src/delivery/postgres-delivery-log';
import { ClarityModel } from '../../src/quality/clarity-model';
import { SOURCE_ADAPTERS } from '../../src/sources/source-adapter';
import { UsgsAdapter } from '../../src/sources/usgs.adapter';
import { PostgresUserStore } from '../../src/users/postgres-user-store';
import type { User } from '../../src/users/user';

const url = process.env.DATABASE_TEST_URL;

function alert(change: Partial<Alert> = {}): Alert {
  return {
    id: randomUUID(),
    externalId: randomUUID(),
    source: 'Test',
    hazard: 'wind',
    type: 'wind',
    severity: 'Moderate',
    area: { type: 'Point', coordinates: [-112.8, 49.7] },
    message: "It's windy",
    guidance: '',
    issuedAt: new Date('2026-11-30T12:00:00Z'),
    ...change,
  };
}

const user: User = {
  id: randomUUID(),
  email: 'user@example.com',
  preference: {
    location: { type: 'Point', coordinates: [-112.83, 49.69] },
    radiusKm: 100.5,
    minSeverity: 'Moderate',
    alertTypes: ['wind', 'earthquake'],
  },
};

// Needs a real PostgreSQL server. Each run uses its own empty schema.
(url ? describe : describe.skip)('PostgreSQL', () => {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  let testUrl: string;
  let database: Database;

  async function admin(sql: string) {
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query(sql);
    await client.end();
  }

  beforeAll(async () => {
    await admin(`CREATE SCHEMA ${schema}`);
    const separator = url!.includes('?') ? '&' : '?';
    testUrl = `${url}${separator}options=-c%20search_path%3D${schema}`;
  });

  afterAll(() => admin(`DROP SCHEMA ${schema} CASCADE`));

  describe('stores', () => {
    beforeAll(async () => {
      database = new Database(testUrl);
      await database.setUp();
    });

    beforeEach(() =>
      database.query(
        'TRUNCATE users, alerts, ignored_alert_ids RESTART IDENTITY CASCADE',
      ),
    );

    afterAll(() => database.onApplicationShutdown());

    it('saves an alert once and reads it back', async () => {
      const store = new PostgresAlertStore(database);
      const first = alert({
        expiresAt: new Date('2999-01-01T00:00:00Z'),
        mandatory: true,
      });

      await expect(store.addIfNew(first)).resolves.toBe(true);
      await expect(
        store.addIfNew({ ...first, id: randomUUID() }),
      ).resolves.toBe(false);

      await expect(store.findById(first.id)).resolves.toEqual(first);
    });

    it('fills in a missing area name without adding again', async () => {
      const store = new PostgresAlertStore(database);
      const first = alert();
      await store.addIfNew(first);

      await expect(
        store.addIfNew({ ...first, id: randomUUID(), areaName: 'Jasper' }),
      ).resolves.toBe(false);

      await expect(store.findById(first.id)).resolves.toMatchObject({
        areaName: 'Jasper',
      });
    });

    it('adds one copy when two feeds save together', async () => {
      const store = new PostgresAlertStore(database);
      const first = alert();

      const added = await Promise.all([
        store.addIfNew(first),
        store.addIfNew({ ...first, id: randomUUID() }),
      ]);

      expect(added.filter(Boolean)).toHaveLength(1);
    });

    it('saves and replaces a quality report', async () => {
      const store = new PostgresAlertStore(database);
      const saved = alert();
      await store.addIfNew(saved);
      const report = { missing: ['guidance'], confusing: [], usedGemini: true };

      await store.update({ ...saved, qualityReport: report });
      const changed = { ...report, confusing: ['Unclear place'] };
      await store.update({ ...saved, qualityReport: changed });

      await expect(store.findById(saved.id)).resolves.toEqual({
        ...saved,
        qualityReport: changed,
      });
    });

    it('lists active alerts, newest first', async () => {
      const store = new PostgresAlertStore(database);
      const older = alert({ issuedAt: new Date('2026-11-29T00:00:00Z') });
      const newer = alert();
      const expired = alert({ expiresAt: new Date('2000-01-01T00:00:00Z') });
      for (const a of [older, expired, newer]) await store.addIfNew(a);

      await expect(store.findLatest(10)).resolves.toEqual([newer, older]);
      await expect(store.findLatest(1)).resolves.toEqual([newer]);
    });

    it('hides removed alerts and never adds them again', async () => {
      const store = new PostgresAlertStore(database);
      const saved = alert();
      const early = alert(); // cancelled before it arrives
      await store.addIfNew(saved);

      await store.remove([saved.externalId, early.externalId]);
      await store.remove([saved.externalId]);

      await expect(store.findById(saved.id)).resolves.toBeUndefined();
      await expect(store.findLatest(10)).resolves.toEqual([]);
      await expect(store.addIfNew(early)).resolves.toBe(false);
    });

    it('finds older versions, even after removal', async () => {
      const store = new PostgresAlertStore(database);
      const older = alert({ issuedAt: new Date('2026-11-29T00:00:00Z') });
      const newer = alert();
      for (const a of [older, newer]) await store.addIfNew(a);
      await store.remove([older.externalId]);

      await expect(
        store.findByExternalIds([older.externalId, newer.externalId]),
      ).resolves.toEqual([newer, older]);
    });

    it('saves a user and changed preferences', async () => {
      const store = new PostgresUserStore(database);
      await store.save(user);
      const changed: User = {
        id: user.id,
        phone: '+1 403 555 0100',
        pushSubscription: { endpoint: 'https://push.example.com/1' },
        preference: { ...user.preference, alertTypes: [] },
      };

      await expect(store.findById(user.id)).resolves.toEqual(user);
      await store.save(changed);

      await expect(store.findAll()).resolves.toEqual([changed]);
    });

    it('returns nothing for text that is not an ID', async () => {
      await expect(
        new PostgresAlertStore(database).findById('unknown'),
      ).resolves.toBeUndefined();
      await expect(
        new PostgresUserStore(database).findById('unknown'),
      ).resolves.toBeUndefined();
      await expect(
        new PostgresDeliveryLog(database).findByUser('unknown'),
      ).resolves.toEqual([]);
    });

    it('keeps delivery history in order', async () => {
      const saved = alert();
      await new PostgresAlertStore(database).addIfNew(saved);
      await new PostgresUserStore(database).save(user);
      const log = new PostgresDeliveryLog(database);
      const failed: DeliveryAttempt = {
        alertId: saved.id,
        userId: user.id,
        channel: 'email',
        status: 'failed',
        attemptedAt: new Date('2026-11-30T12:00:01Z'),
        error: 'Send failed',
      };
      const sent: DeliveryAttempt = {
        alertId: saved.id,
        userId: user.id,
        channel: 'sms',
        status: 'sent',
        attemptedAt: new Date('2026-11-30T12:00:02Z'),
      };

      await log.record(failed);
      await log.record(sent);

      await expect(log.findByUser(user.id)).resolves.toEqual([failed, sent]);
      await expect(log.findSent([saved.id])).resolves.toEqual([sent]);
      await expect(log.findSent([])).resolves.toEqual([]);
    });

    it('explains how to fix a failed connection', async () => {
      const unreachable = new Database('postgresql://u:p@localhost:1/none');

      await expect(unreachable.setUp(1)).rejects.toThrow('DATABASE_URL');
    });
  });

  describe('backend', () => {
    const feed = {
      features: [
        {
          id: 'us6000uei4',
          properties: { mag: 6.8, time: 1796045761024, type: 'earthquake' },
          geometry: { type: 'Point', coordinates: [-93.598, 16.475] },
        },
      ],
    };

    beforeAll(() => {
      process.env.DATABASE_URL = testUrl;
      process.env.SIMULATE_FAILED_CHANNELS = 'web-push,email';
      jest
        .spyOn(globalThis, 'fetch')
        .mockImplementation(() =>
          Promise.resolve(new Response(JSON.stringify(feed))),
        );
    });

    afterAll(() => {
      process.env.DATABASE_URL = '';
      delete process.env.SIMULATE_FAILED_CHANNELS;
      jest.restoreAllMocks();
    });

    async function start(adapters: object[]): Promise<INestApplication<App>> {
      const moduleFixture = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(SOURCE_ADAPTERS)
        .useValue(adapters)
        .overrideProvider(ClarityModel)
        .useValue({
          review: () => Promise.resolve({ problems: [], hasGuidance: false }),
        })
        .compile();
      const app = moduleFixture.createNestApplication<INestApplication<App>>();
      await app.init();
      return app;
    }

    it('keeps data and does not resend after a restart', async () => {
      let app = await start([]);
      const created = await request(app.getHttpServer())
        .post('/users')
        .send({ phone: '+1 403 555 0100', preference: user.preference })
        .expect(201);
      const { id } = created.body as { id: string };
      await request(app.getHttpServer())
        .put(`/users/${id}/preference`)
        .send({
          ...user.preference,
          location: { type: 'Point', coordinates: [-93.6, 16.5] },
        })
        .expect(200);
      await app.close();

      app = await start([new UsgsAdapter()]);
      await app.get(Normalizer, { strict: false }).ingest();
      let attempts: DeliveryAttempt[] = [];
      for (let i = 0; i < 100 && attempts.length === 0; i++) {
        await delay(20);
        const response = await request(app.getHttpServer()).get(
          `/users/${id}/deliveries`,
        );
        attempts = response.body as DeliveryAttempt[];
      }
      expect(attempts.map((a) => `${a.channel} ${a.status}`)).toEqual([
        'sms sent',
      ]);
      await app.close();

      app = await start([new UsgsAdapter()]);
      await app.get(Normalizer, { strict: false }).ingest();
      await delay(100);
      const server = app.getHttpServer();
      const alerts = await request(server).get('/alerts').expect(200);
      expect(alerts.body).toHaveLength(1);
      const history = await request(server).get(`/users/${id}/deliveries`);
      expect(history.body).toHaveLength(1);
      await request(server).get(`/users/${id}/preference`).expect(200);
      await request(server).get('/alerts/unknown').expect(404);
      await app.close();

      // An update that says the same thing is saved but not sent.
      const [first] = alerts.body as Alert[];
      const update = {
        ...first,
        externalId: 'update-1',
        issuedAt: first.issuedAt,
        replaces: [first.externalId],
      };
      app = await start([
        { name: 'Updates', fetch: () => Promise.resolve([update]) },
      ]);
      await app.get(Normalizer, { strict: false }).ingest();
      await delay(100);
      const updated = await request(app.getHttpServer()).get('/alerts');
      expect((updated.body as Alert[]).map((a) => a.externalId)).toEqual([
        'update-1',
      ]);
      const after = await request(app.getHttpServer()).get(
        `/users/${id}/deliveries`,
      );
      expect(after.body).toHaveLength(1);
      await app.close();
    });
  });
});
