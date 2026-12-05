// All live rooms, kept in memory.
import type { Room } from './room';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const code = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

export class Rooms {
  private rooms = new Map<string, Room>();

  constructor(private readonly make: (id: string) => Room) {}

  create(): Room {
    let id = code();
    while (this.rooms.has(id)) id = code();
    const room = this.make(id);
    this.rooms.set(id, room);
    return room;
  }

  get(id: string): Room | undefined {
    return this.rooms.get(id.toUpperCase());
  }
}
