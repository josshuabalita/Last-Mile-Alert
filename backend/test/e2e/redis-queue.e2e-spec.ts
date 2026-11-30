import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { BullDeliveryQueue } from '../../src/delivery/queue/bull-delivery-queue';
import type { DeliveryJob } from '../../src/delivery/queue/delivery-queue';

const url = process.env.REDIS_TEST_URL;
const job = {
  alert: { id: 'a1', issuedAt: new Date('2026-11-30T12:00:00Z') },
  user: { id: 'u1' },
  channel: 'sms',
} as DeliveryJob;

// Needs a real Redis server.
(url ? describe : describe.skip)('BullDeliveryQueue (Redis)', () => {
  let name: string;
  const open: BullDeliveryQueue[] = [];

  beforeEach(() => (name = `test-${randomUUID()}`));

  afterEach(async () => {
    await Promise.all(open.splice(0).map((queue) => queue.onModuleDestroy()));
    const connection = new Redis(url!, { maxRetriesPerRequest: null });
    const queue = new Queue(name, { connection });
    await queue.obliterate({ force: true });
    await queue.close();
    connection.disconnect();
  });

  async function start() {
    const queue = new BullDeliveryQueue(url!, { retryDelayMs: 50 }, name);
    open.push(queue);
    await queue.onModuleInit();
    return queue;
  }

  it('runs a job and restores the date', async () => {
    const queue = await start();
    const received = new Promise<DeliveryJob>((resolve) =>
      queue.process(async (data) => resolve(data)),
    );

    await queue.add(job);

    await expect(received).resolves.toEqual(job);
  });

  it('retries a failed job', async () => {
    const queue = await start();
    const attempts: number[] = [];
    const done = new Promise<void>((resolve) =>
      queue.process(async (_, attempt) => {
        attempts.push(attempt);
        if (attempt < 3) throw new Error('try again');
        resolve();
      }),
    );

    await queue.add(job);
    await done;

    expect(attempts).toEqual([1, 2, 3]);
  });

  it('keeps a queued job across a restart', async () => {
    const before = await start();
    await before.add(job); // nothing is processing yet
    await open.pop()!.onModuleDestroy();

    const after = await start();
    const received = new Promise<DeliveryJob>((resolve) =>
      after.process(async (data) => resolve(data)),
    );

    await expect(received).resolves.toEqual(job);
  });
});
