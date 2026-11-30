import type { DeliveryAttempt } from './delivery-attempt';

/** Delivery history. PostgreSQL can replace the in-memory version later. */
export abstract class DeliveryLog {
  abstract record(attempt: DeliveryAttempt): Promise<void>;
  abstract findByUser(userId: string): Promise<DeliveryAttempt[]>;
}
