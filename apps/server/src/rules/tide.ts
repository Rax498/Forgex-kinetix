// Tide: the group's danger meter. Pure functions.
export const tideLimit = (players: number, extra: number): number => players + extra;
export const tideLost = (tide: number, limit: number): boolean => tide >= limit;
