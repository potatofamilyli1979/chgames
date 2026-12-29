import type { GameState, Meld, PendingHuman, PlayerState, Seat } from "./core/types";
import { STARTING_SCORE } from "./core/game";
import {
  characterName,
  isCharacterId,
  pickWaterMarginCharacters,
  validCharacterSet,
} from "./characters";

export const SAVED_GAME_KEY = "mahjong:saved-game:v1";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function storageOrNull(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTile(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][mpszf]$/.test(value);
}

function isTileArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isTile);
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isMeld(value: unknown): value is Meld {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "number" &&
    (value.kind === "chi" || value.kind === "peng" || value.kind === "gang") &&
    isTileArray(value.tiles) &&
    (value.from === null || isSeat(value.from)) &&
    (value.gangKind === undefined ||
      value.gangKind === "concealed" ||
      value.gangKind === "exposed" ||
      value.gangKind === "added")
  );
}

function isPlayer(value: unknown): value is PlayerState {
  if (!isRecord(value)) return false;
  return (
    isSeat(value.seat) &&
    typeof value.name === "string" &&
    typeof value.isHuman === "boolean" &&
    (value.characterId === undefined || isCharacterId(value.characterId)) &&
    isTileArray(value.hand) &&
    Array.isArray(value.melds) &&
    value.melds.every(isMeld) &&
    isTileArray(value.discards) &&
    isTileArray(value.flowers) &&
    typeof value.score === "number" &&
    Number.isFinite(value.score)
  );
}

function isPending(value: unknown): value is PendingHuman {
  if (!isRecord(value)) return false;
  if (value.kind !== "discard" && value.kind !== "robbed-kong") return false;
  if (!isSeat(value.fromSeat) || !isTile(value.tile)) return false;
  if (
    typeof value.lastTile !== "boolean" ||
    typeof value.canHu !== "boolean" ||
    !Array.isArray(value.options) ||
    !Array.isArray(value.aiHuSeats) ||
    !value.aiHuSeats.every(isSeat)
  ) {
    return false;
  }
  if (value.aiClaim !== null) {
    if (!isRecord(value.aiClaim)) return false;
    if (!isSeat(value.aiClaim.seat)) return false;
    if (
      value.aiClaim.action !== "peng" &&
      value.aiClaim.action !== "gang" &&
      value.aiClaim.action !== "chi"
    ) {
      return false;
    }
  }
  return true;
}

function totalTiles(state: GameState): number {
  return (
    state.wall.length +
    state.players.reduce(
      (sum, player) =>
        sum +
        player.hand.length +
        player.flowers.length +
        player.discards.length +
        player.melds.reduce((meldSum, meld) => meldSum + meld.tiles.length, 0),
      0,
    )
  );
}

export function isGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  if (value.version !== 1 || value.ruleSetId !== "mcr") return false;
  if (!isTileArray(value.wall) || !Array.isArray(value.players) || value.players.length !== 4) {
    return false;
  }
  if (!value.players.every(isPlayer)) return false;
  if (!value.players.every((player: PlayerState, index: number) => player.seat === index)) return false;
  if (!isSeat(value.dealer) || !isSeat(value.current) || !isSeat(value.roundWind)) return false;
  if (value.phase !== "discard" && value.phase !== "claim") return false;
  if (value.result !== null && value.result !== undefined) return false;
  if (value.pending !== null && !isPending(value.pending)) return false;
  if (value.phase === "claim" && value.pending === null) return false;
  if (value.phase === "discard" && value.pending !== null) return false;
  if (typeof value.rngState !== "number" || typeof value.difficulty !== "string") return false;
  if (typeof value.nextMeldId !== "number" || typeof value.nextLogId !== "number") return false;
  if (!Array.isArray(value.log)) return false;
  if (value.result !== null) return false;
  const candidate = value as unknown as GameState;
  return totalTiles(candidate) === 144;
}

export function serializeGame(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeGame(raw: string): GameState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** 旧版存档没有角色 id；按存档种子补上 4 位水浒人物，并把 AI 名字同步成角色名。 */
export function ensurePlayerCharacters(state: GameState): GameState {
  const ids = state.players.map((player) => player.characterId);
  if (validCharacterSet(ids)) return state;
  const characterIds = pickWaterMarginCharacters(state.seed);
  state.players.forEach((player, index) => {
    player.characterId = characterIds[index];
    player.name = player.isHuman ? "你" : characterName(characterIds[index]);
  });
  return state;
}

/**
 * 旧版整场从 0 分起算，未完成对局四家总分恒为 0；新版每人起手 1000 分，总分恒为 4000。
 * 读到总分为 0 的旧存档时，为每家补上 1000 分，保留相对分差并让新的整场结束规则生效。
 */
export function ensureStartingScores(state: GameState): GameState {
  const total = state.players.reduce((sum, player) => sum + player.score, 0);
  if (total !== 0) return state;
  for (const player of state.players) player.score += STARTING_SCORE;
  return state;
}

export function saveGame(
  state: GameState,
  storage: StorageLike | null = storageOrNull(),
): void {
  if (!storage || state.phase === "ended" || state.result) return;
  try {
    storage.setItem(SAVED_GAME_KEY, serializeGame(state));
  } catch {
    /* 隐私模式或配额不足时不阻塞对局 */
  }
}

export function loadSavedGame(
  storage: StorageLike | null = storageOrNull(),
): GameState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVED_GAME_KEY);
    const state = raw ? deserializeGame(raw) : null;
    return state ? ensureStartingScores(ensurePlayerCharacters(state)) : null;
  } catch {
    return null;
  }
}

export function clearSavedGame(storage: StorageLike | null = storageOrNull()): void {
  try {
    storage?.removeItem(SAVED_GAME_KEY);
  } catch {
    /* ignore */
  }
}
