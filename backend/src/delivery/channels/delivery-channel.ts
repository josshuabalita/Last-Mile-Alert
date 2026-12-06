import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';

export type ChannelName = 'web-push' | 'email' | 'sms';

export interface DeliveryChannel {
  readonly name: ChannelName;
  /** True if the channel is set up. */
  isReady(): boolean;
  /** True if the user gave contact details for it. */
  canReach(user: User): boolean;
  send(alert: Alert, user: User): Promise<boolean>;
}

/** The user's contact details were refused. The channel itself works. */
export class RecipientError extends Error {}

/** Injection token for the channels, in failover order. */
export const DELIVERY_CHANNELS = Symbol('DELIVERY_CHANNELS');

export function alertTitle(alert: Alert): string {
  return `${alert.severity} alert: ${alert.hazard}`;
}

export function alertText(alert: Alert): string {
  return [alert.message, alert.guidance, `Source: ${alert.source}`]
    .filter(Boolean)
    .join('\n');
}

/** The same details as the alert page, since email has room. */
export function emailText(alert: Alert): string {
  const time = (date: Date | string) =>
    new Date(date).toLocaleString('en-CA', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  const missing = alert.qualityReport?.missing ?? [];
  return [
    alert.mandatory &&
      'Mandatory alert. Officials sent this to everyone in the area.\n',
    alert.areaName && `Location: ${alert.areaName}`,
    `Issued: ${time(alert.issuedAt)}`,
    alert.expiresAt && `Expires: ${time(alert.expiresAt)}`,
    alert.guidance && `\nGuidance: ${alert.guidance}`,
    `\nMessage: ${alert.message}`,
    missing.length > 0 && `\nThis alert is missing: ${missing.join(', ')}.`,
    `\nSource: ${alert.source}`,
  ]
    .filter(Boolean)
    .join('\n');
}
