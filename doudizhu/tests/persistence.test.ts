import { describe, expect, it } from "vitest";
import { createInitialAppState } from "../src/appState";
import {
  SAVED_GAME_KEY,
  clearSavedGame,
  loadSavedGame,
  saveGameState,
  type SaveStorage,
} from "../src/persistence";

function fakeStorage(): { storage: SaveStorage; values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
      removeItem: (key) => {
        values.delete(key);
      },
    },
  };
}

describe("牌局进度保存", () => {
  it("整份 App 状态可以存进 localStorage 并原样读回", () => {
    const state = createInitialAppState();
    const { storage, values } = fakeStorage();
    saveGameState(state, storage);
    expect(values.has(SAVED_GAME_KEY)).toBe(true);
    expect(loadSavedGame(storage)).toEqual(state);
  });

  it("损坏的 JSON、错误版本或缺字段的状态会被忽略", () => {
    const { storage, values } = fakeStorage();
    values.set(SAVED_GAME_KEY, "{坏数据");
    expect(loadSavedGame(storage)).toBeNull();

    values.set(SAVED_GAME_KEY, JSON.stringify({ version: 999, state: createInitialAppState() }));
    expect(loadSavedGame(storage)).toBeNull();

    values.set(
      SAVED_GAME_KEY,
      JSON.stringify({ version: 1, savedAt: 0, state: { dealId: 1, game: {} } }),
    );
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("可以清除存档", () => {
    const { storage, values } = fakeStorage();
    saveGameState(createInitialAppState(), storage);
    clearSavedGame(storage);
    expect(values.has(SAVED_GAME_KEY)).toBe(false);
    expect(loadSavedGame(storage)).toBeNull();
  });
});
