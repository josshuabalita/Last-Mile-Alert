import { Injectable } from '@nestjs/common';
import type { DeliveryAttempt } from './delivery-attempt';
import { DeliveryLog } from './delivery-log';

@Injectable()
export class InMemoryDeliveryLog extends DeliveryLog {
  private readonly attempts: DeliveryAttempt[] = [];

  async record(attempt: DeliveryAttempt): Promise<void> {
    this.attempts.push(attempt);
  }

  async findByUser(userId: string): Promise<DeliveryAttempt[]> {
    return this.attempts.filter((attempt) => attempt.userId === userId);
  }

  async findSent(alertIds: string[]): Promise<DeliveryAttempt[]> {
    return this.attempts.filter(
      (a) => a.status === 'sent' && alertIds.includes(a.alertId),
    );
  }
}
