import type { Geometry } from 'geojson';
import { Database, isId } from '../database/database';
import type { Alert, Severity } from './alert';
import { AlertStore } from './alert-store';

const SELECT_ALL = `
  SELECT a.*, q.missing, q.confusing, q.used_gemini
  FROM alerts a
  LEFT JOIN quality_reports q ON q.alert_id = a.id`;

const SELECT_STORED = `${SELECT_ALL}
  WHERE a.removed_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM ignored_alert_ids i WHERE i.external_id = a.external_id
    )`;

interface AlertRow {
  id: string;
  external_id: string;
  source: string;
  hazard: string;
  type: string;
  severity: Severity;
  area: Geometry;
  area_name: string | null;
  message: string;
  guidance: string;
  issued_at: Date;
  expires_at: Date | null;
  mandatory: boolean;
  missing: string[] | null;
  confusing: string[] | null;
  used_gemini: boolean | null;
}

export class PostgresAlertStore extends AlertStore {
  constructor(private readonly database: Database) {
    super();
  }

  async addIfNew(alert: Alert): Promise<boolean> {
    // One statement, so two feeds cannot both add it.
    const rows = await this.database.query(
      `INSERT INTO alerts (id, external_id, source, hazard, type, severity,
         area, message, guidance, issued_at, expires_at, mandatory,
         area_name)
       SELECT $1::uuid, $2::text, $3, $4, $5, $6, $7::jsonb, $8, $9,
         $10::timestamptz, $11::timestamptz, $12::boolean, $13::text
       WHERE NOT EXISTS (
         SELECT 1 FROM ignored_alert_ids WHERE external_id = $2::text
       )
       -- Fills in the name for alerts saved without one.
       ON CONFLICT (external_id) DO UPDATE SET area_name = EXCLUDED.area_name
         WHERE alerts.area_name IS NULL AND EXCLUDED.area_name IS NOT NULL
       RETURNING id`,
      [
        alert.id,
        alert.externalId,
        alert.source,
        alert.hazard,
        alert.type,
        alert.severity,
        JSON.stringify(alert.area),
        alert.message,
        alert.guidance,
        alert.issuedAt,
        alert.expiresAt,
        alert.mandatory ?? false,
        alert.areaName,
      ],
    );
    // An older row has its own ID.
    if (rows[0]?.id !== alert.id) return false;
    if (alert.qualityReport) await this.update(alert);
    return true;
  }

  async update(alert: Alert): Promise<void> {
    const report = alert.qualityReport;
    await this.database.query(
      `WITH changed AS (
         UPDATE alerts SET source = $2, hazard = $3, type = $4, severity = $5,
           area = $6, message = $7, guidance = $8, issued_at = $9,
           expires_at = $10
         WHERE id = $1 AND removed_at IS NULL
         RETURNING id
       )
       INSERT INTO quality_reports (alert_id, missing, confusing, used_gemini)
       SELECT id, $11::text[], $12::text[], $13::boolean FROM changed
       WHERE $13::boolean IS NOT NULL
       ON CONFLICT (alert_id) DO UPDATE SET missing = EXCLUDED.missing,
         confusing = EXCLUDED.confusing, used_gemini = EXCLUDED.used_gemini`,
      [
        alert.id,
        alert.source,
        alert.hazard,
        alert.type,
        alert.severity,
        JSON.stringify(alert.area),
        alert.message,
        alert.guidance,
        alert.issuedAt,
        alert.expiresAt,
        report?.missing,
        report?.confusing,
        report?.usedGemini,
      ],
    );
  }

  /** The rows are kept for delivery history. */
  async remove(externalIds: string[]): Promise<void> {
    await this.database.query(
      `WITH ignored AS (
         INSERT INTO ignored_alert_ids (external_id)
         SELECT DISTINCT unnest($1::text[])
         ON CONFLICT DO NOTHING
       )
       UPDATE alerts SET removed_at = now()
       WHERE external_id = ANY($1::text[]) AND removed_at IS NULL`,
      [externalIds],
    );
  }

  async findLatest(limit: number): Promise<Alert[]> {
    const rows = await this.database.query<AlertRow>(
      `${SELECT_STORED}
         AND (a.expires_at IS NULL OR a.expires_at > $1)
       ORDER BY a.issued_at DESC
       LIMIT $2`,
      [new Date(), limit],
    );
    return rows.map(toAlert);
  }

  async findById(id: string): Promise<Alert | undefined> {
    if (!isId(id)) return undefined;
    const [row] = await this.database.query<AlertRow>(
      `${SELECT_STORED} AND a.id = $1`,
      [id],
    );
    return row && toAlert(row);
  }

  async findByExternalIds(externalIds: string[]): Promise<Alert[]> {
    const rows = await this.database.query<AlertRow>(
      `${SELECT_ALL}
       WHERE a.external_id = ANY($1::text[])
       ORDER BY a.issued_at DESC`,
      [externalIds],
    );
    return rows.map(toAlert);
  }
}

function toAlert(row: AlertRow): Alert {
  const alert: Alert = {
    id: row.id,
    externalId: row.external_id,
    source: row.source,
    hazard: row.hazard,
    type: row.type,
    severity: row.severity,
    area: row.area,
    message: row.message,
    guidance: row.guidance,
    issuedAt: row.issued_at,
  };
  if (row.expires_at) alert.expiresAt = row.expires_at;
  if (row.mandatory) alert.mandatory = true;
  if (row.area_name) alert.areaName = row.area_name;
  if (row.missing && row.confusing) {
    alert.qualityReport = {
      missing: row.missing,
      confusing: row.confusing,
      usedGemini: row.used_gemini === true,
    };
  }
  return alert;
}
