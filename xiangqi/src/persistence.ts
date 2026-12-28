import type { Difficulty } from "./ai/search";
import { INITIAL_FEN } from "./core/board";
import { createGame, makeGameMove, type GameState } from "./core/game";
import type { Move } from "./core/types";
import type { Mode } from "./mode";

export const SAVED_GAME_KEY = "xiangqi:saved-game:v1";
const SAVED_GAME_VERSION = 1;
const MAX_SAVED_MOVES = 2000;

export interface SavedGameRecord {
  version: 1;
  fen: string;
  moves: Move[];
  mode: Mode;
  difficulty: Difficulty;
  savedAt: number;
}

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface ResumableGame {
  record: SavedGameRecord;
  state: GameState;
}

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

function isMode(value: unknown): value is Mode {
  return value === "ai" || value === "local";
}

function isDifficulty(value: unknown): value is Difficulty {
  return value === "easy" || value === "normal" || value === "hard";
}

function isMove(value: unknown): value is Move {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < 128 * 128
  );
}

/** 把 localStorage 中读出的原始对象校验成存档；不合法时返回 null。 */
export function parseSavedGameRecord(value: unknown): SavedGameRecord | null {
  if (!isRecord(value)) return null;
  if (value.version !== SAVED_GAME_VERSION) return null;
  if (typeof value.fen !== "string" || value.fen.trim() === "") return null;
  if (!Array.isArray(value.moves)) return null;
  if (value.moves.length === 0 || value.moves.length > MAX_SAVED_MOVES) return null;
  if (!value.moves.every(isMove)) return null;
  if (!isMode(value.mode)) return null;
  if (!isDifficulty(value.difficulty)) return null;
  if (typeof value.savedAt !== "number" || !Number.isFinite(value.savedAt)) return null;

  return {
    version: SAVED_GAME_VERSION,
    fen: value.fen,
    moves: [...value.moves],
    mode: value.mode,
    difficulty: value.difficulty,
    savedAt: value.savedAt,
  };
}

/**
 * 从开局 FEN 重放走子，重建包含悔棋链、棋谱和重复局面历史的完整快照。
 * 任何非法走法、损坏 FEN 或已经结束的对局都不算可继续的对局。
 */
export function restoreSavedGame(record: SavedGameRecord): ResumableGame | null {
  let state: GameState;
  try {
    state = createGame(record.fen);
    for (const move of record.moves) {
      if (!state.legalMoves.includes(move)) return null;
      state = makeGameMove(state, move);
    }
  } catch {
    return null;
  }
  if (state.moves.length === 0 || state.status.type !== "playing") return null;
  return { record, state };
}

/** 读取上次未完成的对局；损坏或已结束的存档会被清理。 */
export function loadSavedGame(storage: StorageLike | null = storageOrNull()): ResumableGame | null {
  if (!storage) return null;
  let raw: string | null;
  try {
    raw = storage.getItem(SAVED_GAME_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed = parseSavedGameRecord(JSON.parse(raw) as unknown);
    const restored = parsed ? restoreSavedGame(parsed) : null;
    if (restored) return restored;
  } catch {
    /* 下面统一清理损坏的存档 */
  }
  try {
    storage.removeItem(SAVED_GAME_KEY);
  } catch {
    /* 忽略隐私模式或存储不可用 */
  }
  return null;
}

/** 保存未完成的对局；无走子或已结束时清理存档。 */
export function saveGame(
  state: GameState,
  mode: Mode,
  difficulty: Difficulty,
  storage: StorageLike | null = storageOrNull(),
): void {
  if (!storage) return;
  try {
    if (state.moves.length === 0 || state.status.type !== "playing") {
      storage.removeItem(SAVED_GAME_KEY);
      return;
    }
    const record: SavedGameRecord = {
      version: SAVED_GAME_VERSION,
      fen: INITIAL_FEN,
      moves: [...state.moves],
      mode,
      difficulty,
      savedAt: Date.now(),
    };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(record));
  } catch {
    /* localStorage 不可用或配额不足时不影响继续下棋 */
  }
}

export function clearSavedGame(storage: StorageLike | null = storageOrNull()): void {
  try {
    storage?.removeItem(SAVED_GAME_KEY);
  } catch {
    /* ignore */
  }
}
