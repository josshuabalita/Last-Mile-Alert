import type { DeliveryAttempt } from './delivery-attempt';

/** Delivery history, in PostgreSQL or memory. */
export abstract class DeliveryLog {
  abstract record(attempt: DeliveryAttempt): Promise<void>;
  abstract findByUser(userId: string): Promise<DeliveryAttempt[]>;
}
