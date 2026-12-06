import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';
import {
  alertTitle,
  DeliveryChannel,
  emailText,
  RecipientError,
} from './delivery-channel';
import { emailHtml } from './email-html';

/** SMTP codes 5.1.x mean the address is wrong. */
const BAD_ADDRESS = /^5\d\d[ -]5\.1\.\d/;

@Injectable()
export class EmailChannel implements DeliveryChannel {
  readonly name = 'email';
  private readonly transport?: Transporter;
  private readonly from?: string;
  private readonly appUrl: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASSWORD');
    const port = Number(config.get('SMTP_PORT') || 587);
    this.from = config.get<string>('SMTP_FROM') || user;
    this.appUrl = config.get<string>('APP_URL') || 'http://localhost:4200';
    if (host && this.from) {
      this.transport = createTransport({
        host,
        port,
        secure: port === 465,
        auth: user ? { user, pass } : undefined,
      });
    }
  }

  isReady(): boolean {
    return Boolean(this.transport);
  }

  canReach(user: User): boolean {
    return Boolean(user.email);
  }

  /** A message that is not an alert, such as a sign-in code. */
  async sendText(to: string, subject: string, text: string): Promise<void> {
    await this.transport?.sendMail({ from: this.from, to, subject, text });
  }

  async send(alert: Alert, user: User): Promise<boolean> {
    if (!this.transport) return false;
    try {
      await this.transport.sendMail({
        from: this.from,
        to: user.email,
        subject: alertTitle(alert),
        text: emailText(alert),
        html: emailHtml(alert, `${this.appUrl}/alerts/${alert.id}`),
      });
    } catch (error) {
      const { command, response } = error as {
        command?: string;
        response?: string;
      };
      if (command === 'RCPT TO' && BAD_ADDRESS.test(response ?? '')) {
        throw new RecipientError('Email address was refused');
      }
      throw error;
    }
    return true;
  }
}
