import type { Contact, User } from './user';

/** User storage, in PostgreSQL or memory. */
export abstract class UserStore {
  abstract save(user: User): Promise<void>;
  abstract findById(id: string): Promise<User | undefined>;
  abstract findAll(): Promise<User[]>;
  /** A user with this email or phone number. */
  abstract findByContact(contact: Contact): Promise<User | undefined>;
  abstract delete(id: string): Promise<void>;
}
