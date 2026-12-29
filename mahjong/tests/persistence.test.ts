import { describe, expect, it } from "vitest";
import { createGame, declareWin, getSelfWin } from "../src/core/game";
import { SAVED_GAME_KEY, clearSavedGame, deserializeGame, loadSavedGame, saveGame } from "../src/persistence";

class MemoryStorage {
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
}

describe("未完成对局存档", () => {
  it("使用带版本键名保存并原样恢复", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 123, difficulty: "hard", humanSeat: 0 });
    saveGame(state, storage);
    expect(SAVED_GAME_KEY).toBe("mahjong:saved-game:v1");
    expect(storage.getItem(SAVED_GAME_KEY)).not.toBeNull();
    const loaded = loadSavedGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.seed).toBe(state.seed);
    expect(loaded?.players.map((player) => player.hand)).toEqual(
      state.players.map((player) => player.hand),
    );
    expect(loaded?.difficulty).toBe("hard");
    expect(loaded?.rngState).toBe(state.rngState);
  });

  it("结束的对局不覆盖存档", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 1, humanSeat: 0 });
    saveGame(state, storage);
    const before = storage.getItem(SAVED_GAME_KEY);
    // 用一手已经成和的牌直接结束，验证 saveGame 不会写入终局。
    const ended = {
      ...state,
      phase: "ended" as const,
      result: { kind: "draw" as const, winner: null, fromSeat: null, winKind: null, evaluation: null, deltas: [0, 0, 0, 0], scores: [0, 0, 0, 0], reason: "test", snapshot: null },
    };
    saveGame(ended, storage);
    expect(storage.getItem(SAVED_GAME_KEY)).toBe(before);
  });

  it("旧版 0 分起算的未完成存档读取时补到每家 1000 分，新版存档保持原样", () => {
    const storage = new MemoryStorage();
    const legacy = createGame({ seed: 6, humanSeat: 0 });
    [40, -10, -5, -25].forEach((score, seat) => {
      legacy.players[seat].score = score;
    });
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(legacy));
    expect(loadSavedGame(storage)?.players.map((player) => player.score)).toEqual([
      1040, 990, 995, 975,
    ]);

    const current = createGame({ seed: 7, humanSeat: 0 });
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(current));
    expect(loadSavedGame(storage)?.players.map((player) => player.score)).toEqual([
      1000, 1000, 1000, 1000,
    ]);
  });

  it("损坏 JSON、未知版本、牌数不守恒都会拒绝恢复", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 2, humanSeat: 0 });
    storage.setItem(SAVED_GAME_KEY, "{broken");
    expect(loadSavedGame(storage)).toBeNull();

    const wrongVersion = { ...state, version: 2 };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(wrongVersion));
    expect(loadSavedGame(storage)).toBeNull();

    const missingTile = JSON.parse(JSON.stringify(state));
    missingTile.wall.pop();
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(missingTile));
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("无存档、空存储、终局状态和损坏子字段都返回 null", () => {
    const storage = new MemoryStorage();
    expect(loadSavedGame(storage)).toBeNull();
    const state = createGame({ seed: 3, humanSeat: 0 });
    const ended = { ...state, phase: "ended", result: { kind: "draw" } };
    expect(deserializeGame(JSON.stringify(ended))).toBeNull();
    const wrongSeats = { ...state, players: state.players.slice(0, 3) };
    expect(deserializeGame(JSON.stringify(wrongSeats))).toBeNull();
    const wrongPhase = { ...state, phase: "claim", pending: null };
    expect(deserializeGame(JSON.stringify(wrongPhase))).toBeNull();
  });

  it("清除存档键", () => {
    const storage = new MemoryStorage();
    saveGame(createGame({ seed: 4, humanSeat: 0 }), storage);
    clearSavedGame(storage);
    expect(storage.getItem(SAVED_GAME_KEY)).toBeNull();
  });

  it("真实终局状态可被识别为不可续玩", () => {
    const state = createGame({ seed: 5, humanSeat: 0 });
    const human = state.players[0];
    human.hand = [
      "1m",
      "2m",
      "4m",
      "5m",
      "6m",
      "7m",
      "8m",
      "9m",
      "5p",
      "5p",
      "7s",
      "7s",
      "7s",
      "3m",
    ];
    state.drawnTile = "3m";
    state.phase = "discard";
    state.current = 0;
    state.drawInfo = {
      source: "normal",
      kongReplacement: false,
      lastTile: false,
      flowersReplaced: 0,
    };
    expect(getSelfWin(state, 0)).not.toBeNull();
    const ended = declareWin(state, 0);
    expect(ended.phase).toBe("ended");
    expect(deserializeGame(JSON.stringify(ended))).toBeNull();
  });
});
