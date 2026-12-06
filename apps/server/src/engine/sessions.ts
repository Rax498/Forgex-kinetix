// All live sessions, kept in memory, by room code.
import type { Session } from './session';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const code = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

export class Sessions {
  private sessions = new Map<string, Session>();

  constructor(private readonly make: (id: string, gameId: string) => Session) {}

  create(gameId: string): Session {
    return this.add((id) => this.make(id, gameId));
  }

  /** Adds a session built by the caller (a custom event) under a new room code. */
  add(make: (id: string) => Session): Session {
    let id = code();
    while (this.sessions.has(id)) id = code();
    const session = make(id);
    this.sessions.set(id, session);
    return session;
  }

  all(): Session[] {
    return [...this.sessions.values()];
  }

  get(id: string): Session | undefined {
    return this.sessions.get(id.toUpperCase());
  }
}
