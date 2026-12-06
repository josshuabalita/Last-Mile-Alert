import type { ConfigService } from '@nestjs/config';
import type { Alert } from '../../../src/alerts/alert';
import { RecipientError } from '../../../src/delivery/channels/delivery-channel';
import { emailHtml } from '../../../src/delivery/channels/email-html';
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
        text: expect.stringMatching(
          /Issued: .+[\s\S]+Guidance: Leave now[\s\S]+Message: Fire near town[\s\S]+Source: Test/,
        ) as string,
        html: expect.stringContaining('Leave now') as string,
      }),
    );
    // Feed text is shown, not run.
    expect(emailHtml({ ...alert, message: '<script>' }, '')).not.toContain(
      '<script>',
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
    expect(mockPush).toHaveBeenCalledWith(
      user.pushSubscription,
      expect.stringContaining(`alerts/${alert.id}`),
      expect.anything(),
    );
  });

  const emailChannel = () =>
    new EmailChannel(
      config({ SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'a@example.com' }),
    );
  const pushChannel = () =>
    new WebPushChannel(
      config({ VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private' }),
    );

  it('reports a wrong email address as the contact failing', async () => {
    mockSendMail.mockRejectedValueOnce({
      command: 'RCPT TO',
      response: '550 5.1.1 No such user',
    });

    await expect(emailChannel().send(alert, user)).rejects.toThrow(
      RecipientError,
    );
  });

  it.each([
    { command: 'RCPT TO', response: '550 5.4.5 Daily limit exceeded' },
    { command: 'AUTH PLAIN', response: '535 5.7.8 Bad login' },
  ])('treats $response as the channel failing', async (failure) => {
    mockSendMail.mockRejectedValueOnce(failure);

    await expect(emailChannel().send(alert, user)).rejects.toBe(failure);
  });

  it.each([404, 410])(
    'reports an expired push subscription (%i)',
    async (statusCode) => {
      mockPush.mockRejectedValueOnce({ statusCode });

      await expect(pushChannel().send(alert, user)).rejects.toThrow(
        RecipientError,
      );
    },
  );

  it('treats a push server error as the channel failing', async () => {
    const failure = { statusCode: 500 };
    mockPush.mockRejectedValueOnce(failure);

    await expect(pushChannel().send(alert, user)).rejects.toBe(failure);
  });
});
