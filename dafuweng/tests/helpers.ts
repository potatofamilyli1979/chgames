import type { GameState, PlayerState } from "../src/core/types";

export class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  keys(): string[] {
    return [...this.values.keys()];
  }
}

export function cloneGame(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function placeCurrent(
  state: GameState,
  position: number,
): GameState {
  const next = cloneGame(state);
  next.players[next.current].position = position;
  next.phase = "await-roll";
  next.pendingTile = null;
  next.pendingCard = null;
  return next;
}

export function cashOf(state: GameState, seat: number): number {
  return (state.players[seat] as PlayerState).cash;
}
