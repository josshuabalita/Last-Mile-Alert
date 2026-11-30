import type { User } from './user';

/** User storage. PostgreSQL can replace the in-memory version later. */
export abstract class UserStore {
  abstract save(user: User): Promise<void>;
  abstract findById(id: string): Promise<User | undefined>;
  abstract findAll(): Promise<User[]>;
}
