import { describe, expect, it } from "vitest";
import { INITIAL_FEN } from "../src/core/board";
import { createGame, makeGameMove, type GameState } from "../src/core/game";
import { encodeMove, moveFrom, moveTo, square } from "../src/core/types";
import {
  SAVED_GAME_KEY,
  clearSavedGame,
  loadSavedGame,
  parseSavedGameRecord,
  restoreSavedGame,
  saveGame,
  type StorageLike,
} from "../src/persistence";

class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function pick(state: GameState, fromRow: number, fromCol: number, toRow: number, toCol: number): number {
  const move = encodeMove(square(fromRow, fromCol), square(toRow, toCol));
  expect(state.legalMoves).toContain(move);
  return move;
}

describe("对局存档", () => {
  it("保存并恢复走子、模式、难度和悔棋历史", () => {
    const storage = new MemoryStorage();
    let game = createGame();
    game = makeGameMove(game, pick(game, 7, 1, 7, 4));
    game = makeGameMove(game, pick(game, 0, 1, 2, 2));
    saveGame(game, "local", "normal", storage);

    const raw = storage.getItem(SAVED_GAME_KEY);
    expect(raw).not.toBeNull();
    const record = JSON.parse(raw as string) as { version: number; fen: string; moves: number[] };
    expect(record.version).toBe(1);
    expect(record.fen).toBe(INITIAL_FEN);
    expect(record.moves).toEqual(game.moves);

    const loaded = loadSavedGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.record.mode).toBe("local");
    expect(loaded?.record.difficulty).toBe("normal");
    expect(loaded?.state.moves).toEqual(game.moves);
    expect(loaded?.state.notations).toEqual(game.notations);
    expect(loaded?.state.turn).toBe("red");
    expect(loaded?.state.parent?.parent).not.toBeNull();
    expect(loaded?.state.legalMoves.length).toBeGreaterThan(0);
  });

  it("电脑尚未应手时也可以继续，恢复后仍轮到电脑", () => {
    const storage = new MemoryStorage();
    let game = createGame();
    game = makeGameMove(game, pick(game, 7, 1, 7, 4));
    saveGame(game, "ai", "hard", storage);
    const loaded = loadSavedGame(storage);
    expect(loaded?.state.turn).toBe("black");
    expect(loaded?.record.difficulty).toBe("hard");
  });

  it("无走子或对局已结束时清理存档", () => {
    const storage = new MemoryStorage();
    saveGame(createGame(), "ai", "hard", storage);
    expect(storage.getItem(SAVED_GAME_KEY)).toBeNull();

    const storage2 = new MemoryStorage();
    let game = createGame();
    game = makeGameMove(game, pick(game, 9, 1, 7, 2));
    saveGame(game, "ai", "easy", storage2);
    expect(storage2.getItem(SAVED_GAME_KEY)).not.toBeNull();
    // 用已经将死的局面验证结束时不保留。
    let mated = createGame("4k4/3P1P3/9/9/9/R8/9/9/9/3K5 w - - 0 1");
    const matingMove = pick(mated, 1, 3, 0, 3);
    mated = makeGameMove(mated, matingMove);
    expect(mated.status.type).toBe("win");
    saveGame(mated, "ai", "easy", storage2);
    expect(storage2.getItem(SAVED_GAME_KEY)).toBeNull();
  });

  it("损坏的 JSON、非法走法和旧版本存档会被清理", () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVED_GAME_KEY, "{not json");
    expect(loadSavedGame(storage)).toBeNull();
    expect(storage.getItem(SAVED_GAME_KEY)).toBeNull();

    storage.setItem(
      SAVED_GAME_KEY,
      JSON.stringify({
        version: 1,
        fen: INITIAL_FEN,
        moves: [0],
        mode: "ai",
        difficulty: "hard",
        savedAt: Date.now(),
      }),
    );
    expect(loadSavedGame(storage)).toBeNull();
    expect(storage.getItem(SAVED_GAME_KEY)).toBeNull();

    storage.setItem(SAVED_GAME_KEY, JSON.stringify({ version: 2, moves: [1, 2] }));
    expect(loadSavedGame(storage)).toBeNull();

    storage.setItem(SAVED_GAME_KEY, JSON.stringify({ savedAt: 1, moves: [] }));
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("记录校验拒绝缺字段和未知模式/难度", () => {
    const valid = {
      version: 1,
      fen: INITIAL_FEN,
      moves: [1, 2, 3],
      mode: "ai",
      difficulty: "hard",
      savedAt: Date.now(),
    };
    expect(parseSavedGameRecord(valid)).not.toBeNull();
    expect(parseSavedGameRecord({ ...valid, mode: "online" })).toBeNull();
    expect(parseSavedGameRecord({ ...valid, difficulty: "master" })).toBeNull();
    expect(parseSavedGameRecord({ ...valid, moves: "not-an-array" })).toBeNull();
    expect(parseSavedGameRecord({ ...valid, moves: [] })).toBeNull();
    expect(parseSavedGameRecord({ ...valid, version: 2 })).toBeNull();
    const parsed = parseSavedGameRecord(valid);
    expect(parsed).not.toBeNull();
    expect(restoreSavedGame(parsed as NonNullable<typeof parsed>)).toBeNull();
    expect(clearSavedGame(new MemoryStorage())).toBeUndefined();
  });

  it("恢复棋局后棋子和走法链一致", () => {
    const storage = new MemoryStorage();
    let game = createGame();
    const move = pick(game, 6, 4, 5, 4);
    game = makeGameMove(game, move);
    saveGame(game, "ai", "normal", storage);
    const loaded = loadSavedGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.state.moves).toEqual([move]);
    expect(loaded?.state.moves.map(moveFrom)).toEqual([square(6, 4)]);
    expect(loaded?.state.moves.map(moveTo)).toEqual([square(5, 4)]);
    expect(loaded?.state.board[square(5, 4)]).not.toBe(0);
  });
});
