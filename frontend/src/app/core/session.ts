import { Injectable, computed, signal } from '@angular/core';

const USER_KEY = 'lastMile.userId';
const CONTACT_KEY = 'lastMile.contact';

/** What the user typed at sign up. The API never sends it back. */
export interface SavedContact {
  email?: string;
  phone?: string;
}

/**
 * Remembers who is using this browser. There is no login, so the user ID the
 * backend gave at sign up is the only thing needed. Storage can be blocked or
 * empty (private windows), so every access is guarded.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly id = signal<string | null>(read(USER_KEY));
  private readonly savedContact = signal<SavedContact | null>(readContact());

  readonly userId = this.id.asReadonly();
  readonly contact = this.savedContact.asReadonly();
  readonly isSignedIn = computed(() => this.id() !== null);

  start(userId: string, contact: SavedContact): void {
    this.id.set(userId);
    this.savedContact.set(contact);
    write(USER_KEY, userId);
    write(CONTACT_KEY, JSON.stringify(contact));
  }

  /** Forgets the user, for example when the backend no longer knows the ID. */
  clear(): void {
    this.id.set(null);
    this.savedContact.set(null);
    remove(USER_KEY);
    remove(CONTACT_KEY);
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

function readContact(): SavedContact | null {
  const raw = read(CONTACT_KEY);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null ? (value as SavedContact) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The ID stays in memory for this tab.
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to remove.
  }
}