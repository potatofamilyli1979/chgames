import type { AppState } from "./appState";

export const SAVED_GAME_KEY = "doudizhu.saved-game";
const SAVE_VERSION = 1;
const PHASES = new Set(["bidding", "doubling", "playing", "finished"]);

export type SaveStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface SavedGame {
  version: number;
  savedAt: number;
  state: AppState;
}

function browserStorage(): SaveStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // 某些隐私模式/受限 WebView 会在读取 localStorage 时直接抛错。
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number");
}

function isNumberTuple(value: unknown, length: number): value is number[] {
  return isNumberArray(value) && value.length === length;
}

function isPhase(value: unknown): value is string {
  return typeof value === "string" && PHASES.has(value);
}

/** 只做够用的结构校验，避免损坏的 localStorage 让界面崩溃。 */
function isAppState(value: unknown): value is AppState {
  if (!isRecord(value) || typeof value.dealId !== "number") return false;
  const { game, session, players } = value;
  if (!isRecord(game) || !isRecord(session)) return false;
  if (!Array.isArray(players) || players.length !== 3) return false;
  if (!players.every((player) => isRecord(player) && typeof player.name === "string")) {
    return false;
  }

  if (!isPhase(game.phase)) return false;
  if (!Array.isArray(game.hands) || game.hands.length !== 3) return false;
  if (!game.hands.every(isNumberArray)) return false;
  if (!isNumberTuple(game.bottom, 3)) return false;
  if (!Array.isArray(game.history)) return false;
  if (!Array.isArray(game.bidOrder) || game.bidOrder.length !== 3) return false;
  if (!Array.isArray(game.bids) || game.bids.length !== 3) return false;
  if (typeof game.highestBid !== "number" || typeof game.highestBidder !== "number") {
    if (game.highestBidder !== null) return false;
  }
  if (typeof game.landlord !== "number" && game.landlord !== null) return false;
  if (game.doubled !== null && typeof game.doubled !== "boolean") return false;
  if (typeof game.currentPlayer !== "number") return false;
  if (typeof game.bombCount !== "number" || typeof game.rocketCount !== "number") return false;
  if (typeof game.passCount !== "number" || typeof game.seed !== "number") return false;

  if (!isNumberTuple(session.balances, 3)) return false;
  if (!isNumberTuple(session.wins, 3) || !isNumberTuple(session.losses, 3)) return false;
  if (typeof session.rounds !== "number" || typeof session.ended !== "boolean") return false;

  return true;
}

export function saveGameState(state: AppState, storage: SaveStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    const saved: SavedGame = { version: SAVE_VERSION, savedAt: Date.now(), state };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(saved));
  } catch {
    // localStorage 满了或被禁用时静默失败；不影响当前对局。
  }
}

export function clearSavedGame(storage: SaveStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVED_GAME_KEY);
  } catch {
    // 忽略受限存储错误
  }
}

export function loadSavedGame(storage: SaveStorage | null = browserStorage()): AppState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVED_GAME_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== SAVE_VERSION) return null;
    if (!isAppState(parsed.state)) return null;
    return parsed.state;
  } catch {
    return null;
  }
}
