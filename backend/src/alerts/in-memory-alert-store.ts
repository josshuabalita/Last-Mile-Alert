import { Injectable } from '@nestjs/common';
import type { Alert } from './alert';
import { AlertStore } from './alert-store';

/** Keeps alerts in memory, so they are lost on restart. */
@Injectable()
export class InMemoryAlertStore extends AlertStore {
  private readonly alerts = new Map<string, Alert>();

  async save(alert: Alert): Promise<void> {
    this.alerts.set(alert.id, alert);
  }

  async has(source: string, externalId: string): Promise<boolean> {
    return [...this.alerts.values()].some(
      (alert) => alert.source === source && alert.externalId === externalId,
    );
  }

  async findLatest(limit: number): Promise<Alert[]> {
    return [...this.alerts.values()]
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
      .slice(0, limit);
  }

  async findById(id: string): Promise<Alert | undefined> {
    return this.alerts.get(id);
  }
}
