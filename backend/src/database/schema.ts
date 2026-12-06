/** Tables are created at startup if they are missing. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text,
  phone text,
  push_subscription jsonb
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  longitude double precision NOT NULL,
  latitude double precision NOT NULL,
  radius_km double precision NOT NULL,
  min_severity text NOT NULL
    CHECK (min_severity IN ('Extreme', 'Severe', 'Moderate', 'Minor')),
  alert_types text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY,
  external_id text NOT NULL UNIQUE,
  source text NOT NULL,
  hazard text NOT NULL,
  type text NOT NULL,
  severity text NOT NULL
    CHECK (severity IN ('Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown')),
  area jsonb NOT NULL,
  message text NOT NULL,
  guidance text NOT NULL DEFAULT '',
  issued_at timestamptz NOT NULL,
  expires_at timestamptz,
  removed_at timestamptz
);
CREATE INDEX IF NOT EXISTS alerts_issued_at ON alerts (issued_at DESC);
-- Also updates tables made before this column.
ALTER TABLE alerts
  ADD COLUMN IF NOT EXISTS mandatory boolean NOT NULL DEFAULT false;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS area_name text;

CREATE TABLE IF NOT EXISTS quality_reports (
  alert_id uuid PRIMARY KEY REFERENCES alerts ON DELETE CASCADE,
  missing text[] NOT NULL,
  confusing text[] NOT NULL,
  used_gemini boolean NOT NULL
);

CREATE TABLE IF NOT EXISTS delivery_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  alert_id uuid NOT NULL REFERENCES alerts ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('web-push', 'email', 'sms')),
  status text NOT NULL CHECK (status IN ('sent', 'failed')),
  attempted_at timestamptz NOT NULL,
  error text
);
CREATE INDEX IF NOT EXISTS delivery_attempts_user_id
  ON delivery_attempts (user_id);

-- Cancelled or replaced alerts, so they are never added again.
CREATE TABLE IF NOT EXISTS ignored_alert_ids (
  external_id text PRIMARY KEY,
  removed_at timestamptz NOT NULL DEFAULT now()
);
`;
