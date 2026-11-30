import type { Alert } from '../../alerts/alert';
import type { User } from '../../users/user';
import type { ChannelName } from '../channels/delivery-channel';

/** One alert for one user on one channel. */
export interface DeliveryJob {
  alert: Alert;
  user: User;
  channel: ChannelName;
}

/** Throwing asks the queue to try the job again. */
export type JobHandler = (job: DeliveryJob, attempt: number) => Promise<void>;

export abstract class DeliveryQueue {
  abstract process(handler: JobHandler): void;
  abstract add(job: DeliveryJob): Promise<void>;
}
