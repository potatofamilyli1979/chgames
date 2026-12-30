import { EVENT_CARD_IDS, eventCard, isEventCardId } from "./core/events";
import { GOD_IDS } from "./core/gods";
import {
  CITY_BY_ID,
  JAIL_SKIP_TURNS,
  MAX_LEVEL,
  MAX_ROUNDS,
  TILE_BY_INDEX,
  TILE_COUNT,
} from "./core/board";
import { isCharacterId } from "./characters";
import type {
  DiceRoll,
  GameResult,
  GameState,
  LogEntry,
  PendingCard,
  Phase,
  PlayerState,
  PropertyState,
  Seat,
} from "./core/types";
import { isDifficulty } from "./settings";

export const SAVED_GAME_KEY = "dafuweng:saved-game:v1";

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

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

function isTileIndex(value: unknown): value is number {
  return isInteger(value) && value >= 0 && value < TILE_COUNT;
}

function isPropertyTile(value: number): boolean {
  return TILE_BY_INDEX[value]?.kind === "property";
}

const PHASES: readonly Phase[] = [
  "await-roll",
  "await-buy",
  "await-upgrade",
  "await-card",
  "await-end",
  "ended",
];

function isPhase(value: unknown): value is Phase {
  return typeof value === "string" && (PHASES as readonly string[]).includes(value);
}

function isPlayer(value: unknown, index: number): value is PlayerState {
  if (!isRecord(value)) return false;
  const gods = value.gods;
  if (!isRecord(gods)) return false;
  if (
    !GOD_IDS.every(
      (god) => isInteger(gods[god]) && (gods[god] as number) >= 0 && (gods[god] as number) <= 9,
    )
  ) {
    return false;
  }
  return (
    value.seat === index &&
    typeof value.name === "string" &&
    isCharacterId(value.characterId) &&
    typeof value.isHuman === "boolean" &&
    isFiniteNumber(value.cash) &&
    value.cash >= 0 &&
    isTileIndex(value.position) &&
    isInteger(value.jailTurns) &&
    value.jailTurns >= 0 &&
    value.jailTurns <= JAIL_SKIP_TURNS * 3 &&
    typeof value.bankrupt === "boolean"
  );
}

function isProperty(value: unknown): value is PropertyState {
  if (!isRecord(value)) return false;
  return isSeat(value.owner) && isInteger(value.level) && value.level >= 1 && value.level <= MAX_LEVEL;
}

function isDiceRoll(value: unknown): value is DiceRoll {
  if (!isRecord(value)) return false;
  if (!isInteger(value.id) || value.id < 1) return false;
  if (!isSeat(value.seat)) return false;
  if (
    !Array.isArray(value.dice) ||
    value.dice.length !== 2 ||
    !value.dice.every((die) => isInteger(die) && die >= 1 && die <= 6)
  ) {
    return false;
  }
  if (
    !isTileIndex(value.from) ||
    !isTileIndex(value.to) ||
    value.total !== value.dice[0] + value.dice[1] ||
    !Array.isArray(value.path) ||
    !value.path.every(isTileIndex) ||
    value.path.length !== value.total ||
    value.path[value.path.length - 1] !== value.to
  ) {
    return false;
  }
  return true;
}

function isPendingCard(value: unknown): value is PendingCard {
  if (!isRecord(value)) return false;
  if (!isEventCardId(value.cardId)) return false;
  const card = eventCard(value.cardId);
  if (!card) return false;
  return (
    (value.cityId === null ||
      (typeof value.cityId === "string" && value.cityId in CITY_BY_ID)) &&
    typeof value.cityName === "string" &&
    typeof value.title === "string" &&
    typeof value.text === "string" &&
    typeof value.result === "string"
  );
}

function isLogEntry(value: unknown): value is LogEntry {
  if (!isRecord(value)) return false;
  return (
    isInteger(value.id) &&
    value.id >= 1 &&
    typeof value.text === "string" &&
    (value.tone === undefined ||
      value.tone === "normal" ||
      value.tone === "good" ||
      value.tone === "money" ||
      value.tone === "danger") &&
    (value.sound === undefined ||
      value.sound === "dice" ||
      value.sound === "buy" ||
      value.sound === "rent" ||
      value.sound === "card" ||
      value.sound === "win")
  );
}

function isResult(value: unknown): value is GameResult {
  if (!isRecord(value)) return false;
  return (
    (value.kind === "bankruptcy" || value.kind === "rounds") &&
    isSeat(value.winner) &&
    typeof value.reason === "string" &&
    Array.isArray(value.ranking) &&
    value.ranking.length === 4 &&
    value.ranking.every(
      (row) =>
        isRecord(row) &&
        isSeat(row.seat) &&
        isFiniteNumber(row.cash) &&
        isFiniteNumber(row.netWorth) &&
        isInteger(row.properties) &&
        row.properties >= 0,
    )
  );
}

function isEventDeck(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(isEventCardId) &&
    new Set(value).size === value.length
  );
}

function sameEventSet(deck: string[], discard: string[]): boolean {
  const combined = [...deck, ...discard];
  return (
    combined.length === EVENT_CARD_IDS.length &&
    new Set(combined).size === EVENT_CARD_IDS.length &&
    combined.every(isEventCardId)
  );
}

export function isGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (!isInteger(value.seed) || value.seed < 1) return false;
  if (!isFiniteNumber(value.rngState)) return false;
  if (!isDifficulty(value.difficulty)) return false;
  if (value.humanSeat !== null && !isSeat(value.humanSeat)) return false;
  if (!Array.isArray(value.players) || value.players.length !== 4) return false;
  if (!value.players.every((player, index) => isPlayer(player, index))) return false;
  if (!isSeat(value.current) || !isPhase(value.phase)) return false;
  if (!isInteger(value.round) || value.round < 1 || value.round > MAX_ROUNDS) return false;
  if (!isInteger(value.turn) || value.turn < 1) return false;
  if (!isInteger(value.nextLogId) || value.nextLogId < 1) return false;
  if (!isInteger(value.nextRollId) || value.nextRollId < 1) return false;
  if (!isRecord(value.ownership)) return false;
  if (!isEventDeck(value.eventDeck) || !isEventDeck(value.eventDiscard)) return false;
  if (!sameEventSet(value.eventDeck, value.eventDiscard)) return false;
  if (value.lastRoll !== null && !isDiceRoll(value.lastRoll)) return false;
  if (value.pendingCard !== null && !isPendingCard(value.pendingCard)) return false;
  if (!Array.isArray(value.log) || value.log.length > 200 || !value.log.every(isLogEntry)) {
    return false;
  }
  if (value.log.length > 0) {
    const lastLogId = (value.log[value.log.length - 1] as LogEntry).id;
    if (lastLogId >= value.nextLogId) return false;
  }
  if (value.result !== null && !isResult(value.result)) return false;
  if (value.phase === "ended" && value.result === null) return false;
  if (value.phase !== "ended" && value.result !== null) return false;

  const playerSeats = new Set((value.players as PlayerState[]).map((player) => player.seat));
  if (playerSeats.size !== 4) return false;

  const ownership = value.ownership as Record<string, unknown>;
  for (const [key, raw] of Object.entries(ownership)) {
    if (!/^\d+$/.test(key)) return false;
    const tile = Number(key);
    if (!isPropertyTile(tile)) return false;
    if (!isProperty(raw)) return false;
    const owner = value.players[raw.owner] as PlayerState;
    if (!owner || owner.bankrupt) return false;
  }

  const current = value.players[value.current] as PlayerState;
  if (!current) return false;
  if (value.phase === "await-buy") {
    if (!isTileIndex(value.pendingTile) || !isPropertyTile(value.pendingTile)) return false;
    if (ownership[String(value.pendingTile)]) return false;
    if (current.bankrupt) return false;
    const tile = TILE_BY_INDEX[value.pendingTile];
    if (!tile?.price || current.cash < tile.price) return false;
    if (value.pendingCard !== null) return false;
  } else if (value.phase === "await-upgrade") {
    if (!isTileIndex(value.pendingTile) || !isPropertyTile(value.pendingTile)) return false;
    const property = ownership[String(value.pendingTile)];
    if (!isProperty(property) || property.owner !== value.current) return false;
    if (property.level >= MAX_LEVEL || current.bankrupt) return false;
    if (value.pendingCard !== null) return false;
  } else if (value.phase === "await-card") {
    if (value.pendingTile !== null || value.pendingCard === null) return false;
  } else if (value.phase === "await-roll") {
    if (value.pendingTile !== null || value.pendingCard !== null) return false;
    if (current.bankrupt || current.jailTurns > 0) return false;
  } else if (value.phase === "await-end") {
    if (value.pendingTile !== null || value.pendingCard !== null) return false;
  } else if (value.phase === "ended") {
    if (value.pendingTile !== null || value.pendingCard !== null) return false;
  }

  for (const player of value.players as PlayerState[]) {
    if (player.bankrupt) {
      if (player.cash !== 0) return false;
      if (Object.values(ownership).some((raw) => isProperty(raw) && raw.owner === player.seat)) {
        return false;
      }
    }
  }
  if (value.phase !== "ended" && value.players.filter((player) => !player.bankrupt).length === 0) {
    return false;
  }
  if (value.lastRoll) {
    const roll = value.lastRoll as DiceRoll;
    if (!value.players[roll.seat] || value.players[roll.seat].bankrupt) return false;
    if (roll.id >= value.nextRollId) return false;
  }
  return true;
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

export function saveGame(
  state: GameState,
  storage: StorageLike | null = storageOrNull(),
): void {
  if (!storage || state.result || state.phase === "ended") return;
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
    return raw ? deserializeGame(raw) : null;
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
