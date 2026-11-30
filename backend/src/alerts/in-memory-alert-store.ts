import { Injectable } from '@nestjs/common';
import type { Alert } from './alert';
import { AlertStore } from './alert-store';

/** Keeps alerts in memory, so they are lost on restart. */
@Injectable()
export class InMemoryAlertStore extends AlertStore {
  private readonly alerts = new Map<string, Alert>();
  private readonly seen = new Set<string>();
  private readonly removed: Alert[] = [];

  async addIfNew(alert: Alert): Promise<boolean> {
    // No await between the check and the save, so feeds cannot collide.
    if (this.seen.has(alert.externalId)) return false;
    this.seen.add(alert.externalId);
    this.alerts.set(alert.id, alert);
    return true;
  }

  async update(alert: Alert): Promise<void> {
    if (this.alerts.has(alert.id)) {
      this.alerts.set(alert.id, alert);
    }
  }

  async remove(externalIds: string[]): Promise<void> {
    externalIds.forEach((externalId) => this.seen.add(externalId));
    for (const alert of this.alerts.values()) {
      if (externalIds.includes(alert.externalId)) {
        this.alerts.delete(alert.id);
        this.removed.push(alert);
      }
    }
  }

  async findLatest(limit: number): Promise<Alert[]> {
    const now = Date.now();
    return [...this.alerts.values()]
      .filter((alert) => !alert.expiresAt || alert.expiresAt.getTime() > now)
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())
      .slice(0, limit);
  }

  async findById(id: string): Promise<Alert | undefined> {
    return this.alerts.get(id);
  }

  async findByExternalIds(externalIds: string[]): Promise<Alert[]> {
    return [...this.alerts.values(), ...this.removed]
      .filter((alert) => externalIds.includes(alert.externalId))
      .sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
  }
}
