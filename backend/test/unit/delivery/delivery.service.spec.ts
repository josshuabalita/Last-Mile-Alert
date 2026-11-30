import type { ConfigService } from '@nestjs/config';
import type { Alert } from '../../../src/alerts/alert';
import { RecipientError } from '../../../src/delivery/channels/delivery-channel';
import type {
  ChannelName,
  DeliveryChannel,
} from '../../../src/delivery/channels/delivery-channel';
import type { DeliveryOptions } from '../../../src/delivery/delivery-options';
import { DeliveryService } from '../../../src/delivery/delivery.service';
import { InMemoryDeliveryLog } from '../../../src/delivery/in-memory-delivery-log';
import { InMemoryDeliveryQueue } from '../../../src/delivery/queue/in-memory-delivery-queue';
import type { User } from '../../../src/users/user';

const alert = { id: 'alert-1' } as Alert;
const user = { id: 'user-1' } as User;

function channel(name: ChannelName) {
  return {
    name,
    isReady: jest.fn(() => true),
    canReach: jest.fn(() => true),
    send: jest.fn(() => Promise.resolve(true)),
  } satisfies DeliveryChannel;
}

describe('DeliveryService', () => {
  let service: DeliveryService;
  let log: InMemoryDeliveryLog;
  let push: ReturnType<typeof channel>;
  let email: ReturnType<typeof channel>;
  let sms: ReturnType<typeof channel>;

  beforeEach(() => {
    log = new InMemoryDeliveryLog();
    push = channel('web-push');
    email = channel('email');
    sms = channel('sms');
  });

  afterEach(() => service.onModuleDestroy());

  function create(options: Partial<DeliveryOptions> = {}, simulate?: string) {
    const config = { get: () => simulate } as unknown as ConfigService;
    const settings = { retryDelayMs: 0, ...options };
    const queue = new InMemoryDeliveryQueue(settings);
    service = new DeliveryService(
      [push, email, sms],
      log,
      queue,
      config,
      settings,
    );
    return service;
  }

  async function history() {
    const attempts = await log.findByUser(user.id);
    return attempts.map((a) => `${a.channel} ${a.status}`);
  }

  it('stops after the first channel that works', async () => {
    await create().deliver(alert, [user]);

    await expect(history()).resolves.toEqual(['web-push sent']);
    expect(email.send).not.toHaveBeenCalled();
  });

  it('retries a channel before giving up on it', async () => {
    push.send.mockRejectedValueOnce(new Error('network'));

    await create().deliver(alert, [user]);

    await expect(history()).resolves.toEqual([
      'web-push failed',
      'web-push sent',
    ]);
  });

  it('switches channels until one works', async () => {
    push.send.mockResolvedValue(false);
    email.send.mockRejectedValue(new Error('mail server down'));

    await create().deliver(alert, [user]);

    await expect(history()).resolves.toEqual([
      'web-push failed',
      'web-push failed',
      'web-push failed',
      'email failed',
      'email failed',
      'email failed',
      'sms sent',
    ]);
  });

  it('records the failures when every channel fails', async () => {
    for (const c of [push, email, sms]) c.send.mockResolvedValue(false);

    await expect(create().deliver(alert, [user])).resolves.toBeUndefined();

    await expect(history()).resolves.toHaveLength(9);
  });

  it('skips channels that cannot be used', async () => {
    push.canReach.mockReturnValue(false);
    email.isReady.mockReturnValue(false);

    await create().deliver(alert, [user]);

    await expect(history()).resolves.toEqual(['sms sent']);
  });

  it('stops calling a channel once its circuit opens', async () => {
    push.send.mockResolvedValue(false);
    create({ failuresToOpen: 3 });

    await service.deliver(alert, [user]);
    push.send.mockClear();
    await service.deliver(alert, [user]);

    expect(push.send).not.toHaveBeenCalled();
    expect(email.send).toHaveBeenCalledTimes(2);
  });

  it('treats a slow send as a failure', async () => {
    push.send.mockReturnValue(new Promise<boolean>(() => undefined));

    await create({ attempts: 1, sendTimeoutMs: 20 }).deliver(alert, [user]);

    await expect(history()).resolves.toEqual(['web-push failed', 'email sent']);
  });

  it('does not send again when history cannot be saved', async () => {
    jest.spyOn(log, 'record').mockRejectedValue(new Error('database down'));

    await create().deliver(alert, [user]);

    expect(push.send).toHaveBeenCalledTimes(1);
    expect(email.send).not.toHaveBeenCalled();
  });

  const warning = (id: string, message: string) =>
    ({ ...alert, id, message }) as Alert;

  it('does not send an update that says nothing new', async () => {
    const first = warning('a', 'Snow tonight');
    const repeat = warning('b', 'Snow tonight');
    const again = warning('c', 'Snow tonight');
    create();

    await service.deliver(first, [user]);
    await service.deliver(repeat, [user], [first]);
    await service.deliver(again, [user], [repeat, first]);

    expect(push.send).toHaveBeenCalledTimes(1);
  });

  it('sends an update when the warning changes, or changes back', async () => {
    const first = warning('a', 'Leave within 5 hours');
    const changed = warning('b', 'Leave now');
    const back = warning('c', 'Leave within 5 hours');
    create();

    await service.deliver(first, [user]);
    await service.deliver(changed, [user], [first]);
    await service.deliver(back, [user], [changed, first]);

    expect(push.send).toHaveBeenCalledTimes(3);
  });

  it('sends a repeat to a user who never got the first one', async () => {
    const first = warning('a', 'Snow tonight');
    const other = { id: 'user-2' } as User;
    create();

    await service.deliver(first, [user]);
    push.send.mockClear();
    await service.deliver(warning('b', 'Snow tonight'), [user, other], [first]);

    expect(push.send.mock.calls).toHaveLength(1);
  });

  it('sends the update when history cannot be read', async () => {
    jest.spyOn(log, 'findSent').mockRejectedValue(new Error('database down'));

    await create().deliver(alert, [user], [alert]);

    expect(push.send).toHaveBeenCalledTimes(1);
  });

  it('moves on at once when contact details are refused', async () => {
    push.send.mockRejectedValue(new RecipientError('expired'));

    await create().deliver(alert, [user]);

    await expect(history()).resolves.toEqual(['web-push failed', 'email sent']);
  });

  it('keeps a channel open when contacts are refused', async () => {
    push.send.mockRejectedValue(new RecipientError('expired'));
    create({ failuresToOpen: 2 });
    for (let i = 0; i < 4; i++) await service.deliver(alert, [user]);
    push.send.mockResolvedValue(true);
    email.send.mockClear();

    await service.deliver(alert, [user]);

    expect((await history()).at(-1)).toBe('web-push sent');
    expect(email.send).not.toHaveBeenCalled();
  });

  it('can simulate failed channels', async () => {
    email.isReady.mockReturnValue(false);

    await create({ attempts: 1 }, 'web-push, email').deliver(alert, [user]);

    await expect(history()).resolves.toEqual([
      'web-push failed',
      'email failed',
      'sms sent',
    ]);
    expect(push.send).not.toHaveBeenCalled();
  });
});
