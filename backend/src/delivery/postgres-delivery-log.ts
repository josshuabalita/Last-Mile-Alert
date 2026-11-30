import { Database, isId } from '../database/database';
import type { ChannelName } from './channels/delivery-channel';
import type { DeliveryAttempt } from './delivery-attempt';
import { DeliveryLog } from './delivery-log';

interface AttemptRow {
  alert_id: string;
  user_id: string;
  channel: ChannelName;
  status: DeliveryAttempt['status'];
  attempted_at: Date;
  error: string | null;
}

export class PostgresDeliveryLog extends DeliveryLog {
  constructor(private readonly database: Database) {
    super();
  }

  async record(attempt: DeliveryAttempt): Promise<void> {
    await this.database.query(
      `INSERT INTO delivery_attempts
         (alert_id, user_id, channel, status, attempted_at, error)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        attempt.alertId,
        attempt.userId,
        attempt.channel,
        attempt.status,
        attempt.attemptedAt,
        attempt.error,
      ],
    );
  }

  async findByUser(userId: string): Promise<DeliveryAttempt[]> {
    if (!isId(userId)) return [];
    const rows = await this.database.query<AttemptRow>(
      'SELECT * FROM delivery_attempts WHERE user_id = $1 ORDER BY id',
      [userId],
    );
    return rows.map(toAttempt);
  }

  async findSent(alertIds: string[]): Promise<DeliveryAttempt[]> {
    const rows = await this.database.query<AttemptRow>(
      `SELECT * FROM delivery_attempts
       WHERE alert_id = ANY($1::uuid[]) AND status = 'sent'
       ORDER BY id`,
      [alertIds],
    );
    return rows.map(toAttempt);
  }
}

function toAttempt(row: AttemptRow): DeliveryAttempt {
  return {
    alertId: row.alert_id,
    userId: row.user_id,
    channel: row.channel,
    status: row.status,
    attemptedAt: row.attempted_at,
    ...(row.error !== null && { error: row.error }),
  };
}
