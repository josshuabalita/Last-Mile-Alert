import { Injectable, computed, signal } from '@angular/core';

const USER_KEY = 'lastMile.userId';
const CONTACT_KEY = 'lastMile.contact';

export interface SavedContact {
  email?: string;
  phone?: string;
}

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
