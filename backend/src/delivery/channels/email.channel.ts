import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';
import { alertText, alertTitle, DeliveryChannel } from './delivery-channel';

@Injectable()
export class EmailChannel implements DeliveryChannel {
  readonly name = 'email';
  private readonly transport?: Transporter;
  private readonly from?: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASSWORD');
    const port = Number(config.get('SMTP_PORT') || 587);
    this.from = config.get<string>('SMTP_FROM') || user;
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

  async send(alert: Alert, user: User): Promise<boolean> {
    if (!this.transport) return false;
    await this.transport.sendMail({
      from: this.from,
      to: user.email,
      subject: alertTitle(alert),
      text: alertText(alert),
    });
    return true;
  }
}
