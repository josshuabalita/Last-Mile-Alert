import { Database, isId } from '../database/database';
import { Contact, contactKey, MinSeverity, User } from './user';
import { UserStore } from './user-store';

const SELECT_USERS = `
  SELECT u.*, p.longitude, p.latitude, p.radius_km, p.min_severity,
    p.alert_types
  FROM users u
  JOIN preferences p ON p.user_id = u.id`;

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  push_subscription: Contact['pushSubscription'] | null;
  longitude: number;
  latitude: number;
  radius_km: number;
  min_severity: MinSeverity;
  alert_types: string[];
}

export class PostgresUserStore extends UserStore {
  constructor(private readonly database: Database) {
    super();
  }

  /** Saves the user and preferences together. */
  async save(user: User): Promise<void> {
    const { location, radiusKm, minSeverity, alertTypes } = user.preference;
    const [longitude, latitude] = location.coordinates;
    await this.database.query(
      `WITH saved AS (
         INSERT INTO users (id, email, phone, push_subscription)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           push_subscription = EXCLUDED.push_subscription
         RETURNING id
       )
       INSERT INTO preferences (user_id, longitude, latitude, radius_km,
         min_severity, alert_types)
       SELECT id, $5::float8, $6::float8, $7::float8, $8, $9::text[]
       FROM saved
       ON CONFLICT (user_id) DO UPDATE SET longitude = EXCLUDED.longitude,
         latitude = EXCLUDED.latitude, radius_km = EXCLUDED.radius_km,
         min_severity = EXCLUDED.min_severity,
         alert_types = EXCLUDED.alert_types`,
      [
        user.id,
        user.email,
        user.phone,
        user.pushSubscription && JSON.stringify(user.pushSubscription),
        longitude,
        latitude,
        radiusKm,
        minSeverity,
        alertTypes,
      ],
    );
  }

  async findById(id: string): Promise<User | undefined> {
    if (!isId(id)) return undefined;
    const [row] = await this.database.query<UserRow>(
      `${SELECT_USERS} WHERE u.id = $1`,
      [id],
    );
    return row && toUser(row);
  }

  async findAll(): Promise<User[]> {
    const rows = await this.database.query<UserRow>(SELECT_USERS);
    return rows.map(toUser);
  }

  async findByContact({ email, phone }: Contact): Promise<User | undefined> {
    const [row] = await this.database.query<UserRow>(
      `${SELECT_USERS}
       WHERE lower(u.email) = $1
         OR regexp_replace(u.phone, '[^0-9]', '', 'g') = $2
       LIMIT 1`,
      [
        email ? contactKey(email) : null,
        phone ? contactKey(undefined, phone) : null,
      ],
    );
    return row && toUser(row);
  }

  /** Preferences and delivery history are deleted with the user. */
  async delete(id: string): Promise<void> {
    if (!isId(id)) return;
    await this.database.query('DELETE FROM users WHERE id = $1', [id]);
  }
}

function toUser(row: UserRow): User {
  const user: User = {
    id: row.id,
    preference: {
      location: { type: 'Point', coordinates: [row.longitude, row.latitude] },
      radiusKm: row.radius_km,
      minSeverity: row.min_severity,
      alertTypes: row.alert_types,
    },
  };
  if (row.email) user.email = row.email;
  if (row.phone) user.phone = row.phone;
  if (row.push_subscription) user.pushSubscription = row.push_subscription;
  return user;
}
