import { describe, expect, it } from "vitest";
import { createGame, dismissCard, endTurn, rollDice } from "../src/core/game";
import { EVENT_CARDS } from "../src/core/events";
import {
  SAVED_GAME_KEY,
  clearSavedGame,
  deserializeGame,
  isGameState,
  loadSavedGame,
  saveGame,
  serializeGame,
} from "../src/persistence";
import { MemoryStorage, placeCurrent } from "./helpers";

describe("未完成对局保存", () => {
  it("使用带版本键名保存并原样恢复", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 123, difficulty: "hard", humanSeat: 0 });
    saveGame(state, storage);
    expect(SAVED_GAME_KEY).toBe("dafuweng:saved-game:v1");
    expect(storage.getItem(SAVED_GAME_KEY)).not.toBeNull();
    const loaded = loadSavedGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.seed).toBe(state.seed);
    expect(loaded?.difficulty).toBe("hard");
    expect(loaded?.rngState).toBe(state.rngState);
    expect(loaded?.players.map((player) => player.characterId)).toEqual(
      state.players.map((player) => player.characterId),
    );
    expect(loaded?.eventDeck).toEqual(state.eventDeck);
  });

  it("购买、升级、抽卡和服刑等中间阶段都能往返", () => {
    const storage = new MemoryStorage();
    let state = rollDice(placeCurrent(createGame({ seed: 7, humanSeat: 0 }), 0), [1, 2]);
    expect(state.phase).toBe("await-buy");
    saveGame(state, storage);
    expect(loadSavedGame(storage)?.phase).toBe("await-buy");

    const upgrade = placeCurrent(createGame({ seed: 8, humanSeat: 0 }), 0);
    upgrade.ownership["3"] = { owner: 0, level: 1 };
    state = rollDice(upgrade, [1, 2]);
    expect(state.phase).toBe("await-upgrade");
    saveGame(state, storage);
    expect(loadSavedGame(storage)?.phase).toBe("await-upgrade");

    const card = placeCurrent(createGame({ seed: 9, humanSeat: 0 }), 19);
    card.eventDeck = ["bianliang-curfew"];
    card.eventDiscard = EVENT_CARDS.map((entry) => entry.id).filter((id) => id !== "bianliang-curfew");
    const drawn = rollDice(card, [1, 1]);
    expect(drawn.phase).toBe("await-card");
    saveGame(drawn, storage);
    const loaded = loadSavedGame(storage);
    expect(loaded?.phase).toBe("await-card");
    expect(loaded?.players[0].jailTurns).toBe(1);
    expect(loaded?.pendingCard?.title).toBe("东京夜禁");
    expect(loaded?.eventDiscard).toContain("bianliang-curfew");

    const afterCard = dismissCard(loaded!);
    saveGame(afterCard, storage);
    expect(loadSavedGame(storage)?.phase).toBe("await-end");
  });

  it("结束的对局不覆盖存档，清除后返回 null", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 1, humanSeat: 0 });
    saveGame(state, storage);
    const before = storage.getItem(SAVED_GAME_KEY);
    saveGame({ ...state, phase: "ended", result: state.result }, storage);
    expect(storage.getItem(SAVED_GAME_KEY)).toBe(before);
    clearSavedGame(storage);
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("损坏 JSON、未知版本、非法地产或错误阶段都会拒绝恢复", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 2, humanSeat: 0 });
    storage.setItem(SAVED_GAME_KEY, "{broken");
    expect(loadSavedGame(storage)).toBeNull();

    const wrongVersion = { ...state, version: 2 };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(wrongVersion));
    expect(loadSavedGame(storage)).toBeNull();

    const illegalLevel = JSON.parse(JSON.stringify(state));
    illegalLevel.ownership["3"] = { owner: 0, level: 9 };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(illegalLevel));
    expect(loadSavedGame(storage)).toBeNull();

    const badCorner = JSON.parse(JSON.stringify(state));
    badCorner.ownership["0"] = { owner: 0, level: 1 };
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(badCorner));
    expect(loadSavedGame(storage)).toBeNull();

    const pendingMismatch = JSON.parse(JSON.stringify(state));
    pendingMismatch.phase = "await-end";
    pendingMismatch.pendingTile = 3;
    storage.setItem(SAVED_GAME_KEY, JSON.stringify(pendingMismatch));
    expect(loadSavedGame(storage)).toBeNull();
  });

  it("重复或缺失的事件牌、负现金、错误座位与终局不一致都拒绝", () => {
    const state = createGame({ seed: 3, humanSeat: 0 });
    const duplicate = JSON.parse(JSON.stringify(state));
    duplicate.eventDeck[0] = duplicate.eventDeck[1];
    expect(isGameState(duplicate)).toBe(false);

    const missing = JSON.parse(JSON.stringify(state));
    missing.eventDeck.pop();
    expect(isGameState(missing)).toBe(false);

    const negative = JSON.parse(JSON.stringify(state));
    negative.players[0].cash = -10;
    expect(isGameState(negative)).toBe(false);

    const wrongSeat = JSON.parse(JSON.stringify(state));
    wrongSeat.players[0].seat = 1;
    expect(isGameState(wrongSeat)).toBe(false);

    const endedWithoutResult = JSON.parse(JSON.stringify(state));
    endedWithoutResult.phase = "ended";
    expect(isGameState(endedWithoutResult)).toBe(false);

    const resultWithoutEnd = JSON.parse(JSON.stringify(state));
    resultWithoutEnd.result = {
      kind: "rounds",
      winner: 0,
      reason: "test",
      ranking: [
        { seat: 0, cash: 30000, netWorth: 30000, properties: 0 },
        { seat: 1, cash: 30000, netWorth: 30000, properties: 0 },
        { seat: 2, cash: 30000, netWorth: 30000, properties: 0 },
        { seat: 3, cash: 30000, netWorth: 30000, properties: 0 },
      ],
    };
    expect(isGameState(resultWithoutEnd)).toBe(false);
  });

  it("存档往返不会改变可复现的骰子序列", () => {
    const storage = new MemoryStorage();
    const state = createGame({ seed: 5, humanSeat: 0 });
    saveGame(state, storage);
    const loaded = loadSavedGame(storage)!;
    const fromOriginal = rollDice(state);
    const fromLoaded = rollDice(loaded);
    expect(fromLoaded.lastRoll).toEqual(fromOriginal.lastRoll);
    expect(fromLoaded.rngState).toBe(fromOriginal.rngState);
    expect(fromLoaded.log.map((entry) => entry.text)).toEqual(
      fromOriginal.log.map((entry) => entry.text),
    );
  });

  it("同一条存档可被反复读取，结束对局后不再写档", () => {
    const storage = new MemoryStorage();
    let state = createGame({ seed: 6, humanSeat: 1 });
    state = endTurn({ ...state, phase: "await-end" });
    saveGame(state, storage);
    expect(loadSavedGame(storage)?.current).toBe(2);
    expect(serializeGame(state)).toBe(JSON.stringify(state));
    expect(deserializeGame(serializeGame(state))).not.toBeNull();
  });
});
