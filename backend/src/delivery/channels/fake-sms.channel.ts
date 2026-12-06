import { Injectable, Logger } from '@nestjs/common';
import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';
import { alertTitle, DeliveryChannel } from './delivery-channel';

/** Logs the text instead of sending a real SMS. */
@Injectable()
export class FakeSmsChannel implements DeliveryChannel {
  readonly name = 'sms';
  private readonly logger = new Logger(FakeSmsChannel.name);

  isReady(): boolean {
    return true;
  }

  canReach(user: User): boolean {
    return Boolean(user.phone);
  }

  /** A message that is not an alert, such as a sign-in code. */
  async sendText(phone: string, text: string): Promise<void> {
    this.logger.log(`SMS to ***${phone.slice(-4)}: ${text}`);
  }

  async send(alert: Alert, user: User): Promise<boolean> {
    // Only the last digits are logged.
    this.logger.log(
      `SMS to ***${user.phone?.slice(-4)}: ${alertTitle(alert)}. ${alert.message}`,
    );
    return true;
  }
}
