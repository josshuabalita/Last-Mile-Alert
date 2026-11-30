import { Injectable } from '@nestjs/common';
import type { User } from './user';
import { UserStore } from './user-store';

/** Keeps users in memory, so they are lost on restart. */
@Injectable()
export class InMemoryUserStore extends UserStore {
  private readonly users = new Map<string, User>();

  async save(user: User): Promise<void> {
    this.users.set(user.id, user);
  }

  async findById(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async findAll(): Promise<User[]> {
    return [...this.users.values()];
  }
}
