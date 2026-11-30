import { BullDeliveryQueue } from '../../../src/delivery/queue/bull-delivery-queue';
import type { DeliveryJob } from '../../../src/delivery/queue/delivery-queue';

describe('BullDeliveryQueue without Redis', () => {
  it('still runs the job, using memory', async () => {
    // Nothing listens on port 1.
    const queue = new BullDeliveryQueue('redis://127.0.0.1:1', {});
    const handler = jest.fn(() => Promise.resolve());
    queue.process(handler);
    const job = { channel: 'sms' } as DeliveryJob;

    await queue.add(job);
    await queue.onModuleDestroy();

    expect(handler).toHaveBeenCalledWith(job, 1);
  });
});
