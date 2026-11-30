import type { ChannelName } from './channels/delivery-channel';

export interface DeliveryAttempt {
  alertId: string;
  userId: string;
  channel: ChannelName;
  status: 'sent' | 'failed';
  attemptedAt: Date;
  error?: string;
}
