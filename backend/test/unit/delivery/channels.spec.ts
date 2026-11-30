import type { ConfigService } from '@nestjs/config';
import type { Alert } from '../../../src/alerts/alert';
import { EmailChannel } from '../../../src/delivery/channels/email.channel';
import { FakeSmsChannel } from '../../../src/delivery/channels/fake-sms.channel';
import { WebPushChannel } from '../../../src/delivery/channels/web-push.channel';
import type { User } from '../../../src/users/user';

const mockSendMail = jest.fn();
const mockPush = jest.fn();

jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: mockSendMail }),
}));
jest.mock('web-push', () => ({
  __esModule: true,
  default: { sendNotification: (...args: unknown[]) => mockPush(...args) },
}));

const alert = {
  severity: 'Severe',
  hazard: 'Wildfire',
  message: 'Fire near town',
  guidance: 'Leave now',
  source: 'Test',
} as Alert;

const user = {
  id: '1',
  email: 'user@example.com',
  phone: '+1 403 555 0100',
  pushSubscription: { endpoint: 'https://push.example.com/abc' },
} as User;

function config(settings: Record<string, string> = {}) {
  return { get: (name: string) => settings[name] } as ConfigService;
}

describe('delivery channels', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fake SMS reaches users with a phone', async () => {
    const sms = new FakeSmsChannel();

    expect(sms.canReach(user)).toBe(true);
    await expect(sms.send(alert, user)).resolves.toBe(true);
  });

  it('email and web push are off without settings', () => {
    expect(new EmailChannel(config()).isReady()).toBe(false);
    expect(new WebPushChannel(config()).isReady()).toBe(false);
  });

  it('sends the alert by email', async () => {
    const email = new EmailChannel(
      config({ SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'a@example.com' }),
    );

    await expect(email.send(alert, user)).resolves.toBe(true);

    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Severe alert: Wildfire',
        text: 'Fire near town\nLeave now\nSource: Test',
      }),
    );
  });

  it('sends the alert by web push', async () => {
    const push = new WebPushChannel(
      config({ VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private' }),
    );

    await expect(push.send(alert, user)).resolves.toBe(true);

    expect(mockPush).toHaveBeenCalledWith(
      user.pushSubscription,
      expect.stringContaining('Severe alert: Wildfire'),
      expect.anything(),
    );
  });
});
