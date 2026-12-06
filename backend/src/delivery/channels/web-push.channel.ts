import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import webPush, { PushSubscription, VapidKeys } from 'web-push';
import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';
import {
  alertText,
  alertTitle,
  DeliveryChannel,
  RecipientError,
} from './delivery-channel';

const KEEP_SECONDS = 3600;
/** Replies for a subscription that no longer exists. */
const GONE = [404, 410];

@Injectable()
export class WebPushChannel implements DeliveryChannel {
  readonly name = 'web-push';
  private readonly keys?: VapidKeys;
  private readonly subject: string;

  constructor(config: ConfigService) {
    const publicKey = config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = config.get<string>('VAPID_PRIVATE_KEY');
    this.keys = publicKey && privateKey ? { publicKey, privateKey } : undefined;
    this.subject =
      config.get<string>('VAPID_SUBJECT') || 'mailto:admin@example.com';
  }

  isReady(): boolean {
    return Boolean(this.keys);
  }

  canReach(user: User): boolean {
    return Boolean(user.pushSubscription);
  }

  async send(alert: Alert, user: User): Promise<boolean> {
    if (!this.keys || !user.pushSubscription) return false;
    // The shape Angular's service worker expects.
    const payload = JSON.stringify({
      notification: {
        title: alertTitle(alert),
        body: alertText(alert),
        // Clicking it opens the alert.
        data: {
          onActionClick: {
            default: {
              operation: 'navigateLastFocusedOrOpen',
              url: `alerts/${alert.id}`,
            },
          },
        },
      },
    });
    try {
      await webPush.sendNotification(
        user.pushSubscription as unknown as PushSubscription,
        payload,
        {
          vapidDetails: { subject: this.subject, ...this.keys },
          TTL: KEEP_SECONDS,
        },
      );
    } catch (error) {
      const { statusCode } = error as { statusCode?: number };
      if (statusCode && GONE.includes(statusCode)) {
        throw new RecipientError('Push subscription has expired');
      }
      throw error;
    }
    return true;
  }
}
