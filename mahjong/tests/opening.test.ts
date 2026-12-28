import { describe, expect, it } from "vitest";
import {
  createGame,
  createNextHand,
  resetToNewGame,
} from "../src/core/game";
import { openingDealOrder, rollOpening } from "../src/core/opening";
import { getRuleSet } from "../src/core/rule-set";
import { shuffleWithState } from "../src/core/rng";
import {
  isFlower,
  sortTiles,
  type TileId,
} from "../src/core/tiles";
import type { Seat } from "../src/core/types";
import {
  characterName,
  pickWaterMarginCharacters,
  validCharacterSet,
} from "../src/characters";
import { ensurePlayerCharacters } from "../src/persistence";

describe("掷骰起牌与发牌动画数据", () => {
  it("两枚骰子为 1–6，点数之和决定起牌座位", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const dealer of [0, 1, 2, 3] as Seat[]) {
        const opening = rollOpening(seed, dealer);
        expect(opening.dice[0]).toBeGreaterThanOrEqual(1);
        expect(opening.dice[0]).toBeLessThanOrEqual(6);
        expect(opening.dice[1]).toBeGreaterThanOrEqual(1);
        expect(opening.dice[1]).toBeLessThanOrEqual(6);
        expect(opening.total).toBe(opening.dice[0] + opening.dice[1]);
        expect(opening.startSeat).toBe((dealer + opening.total - 1) % 4);
      }
    }
    expect(rollOpening(77, 0).dice).toEqual(rollOpening(77, 0).dice);
  });

  it("53 张牌按起牌座位每轮四家各一张，最后庄家多一张", () => {
    const opening = rollOpening(20261228, 0);
    const order = openingDealOrder(opening, 0);
    expect(order).toHaveLength(53);
    for (let round = 0; round < 13; round += 1) {
      for (let offset = 0; offset < 4; offset += 1) {
        expect(order[round * 4 + offset]).toBe((opening.startSeat + offset) % 4);
      }
    }
    expect(order[52]).toBe(0);
  });
});

describe("四家角色、掷骰与发牌结果", () => {
  const seed = 20261228;
  const state = createGame({ seed, dealer: 0, humanSeat: 0 });

  it("每桌四位不同水浒角色，人类叫“你”，电脑叫角色名", () => {
    const ids = state.players.map((player) => player.characterId);
    expect(validCharacterSet(ids)).toBe(true);
    expect(state.players[0].isHuman).toBe(true);
    expect(state.players[0].name).toBe("你");
    for (let seat = 1; seat < 4; seat += 1) {
      expect(state.players[seat].isHuman).toBe(false);
      expect(state.players[seat].name).toBe(characterName(ids[seat]));
    }
    expect(ids).toEqual(pickWaterMarginCharacters(seed));
  });

  it("存档里带上了骰子与起牌座位，并写入牌谱", () => {
    expect(state.opening).toEqual(rollOpening(seed, 0));
    const text = state.log.map((entry) => entry.text).join("\n");
    expect(text).toContain(`掷骰：${state.opening!.dice[0]} + ${state.opening!.dice[1]}`);
    expect(text).toContain("起牌");
  });

  it("实际发牌顺序与开局动画使用同一份骰子顺序", () => {
    const rules = getRuleSet("mcr");
    const shuffled = shuffleWithState(rules.tiles, state.seed);
    const wall = shuffled.items.slice();
    const hands: TileId[][] = [[], [], [], []];
    const flowers: TileId[][] = [[], [], [], []];
    const order = openingDealOrder(state.opening!, state.dealer);
    for (let index = 0; index < 52; index += 1) {
      hands[order[index]].push(wall.shift() as TileId);
    }
    hands[state.dealer].push(wall.shift() as TileId);
    for (let step = 0; step < 4; step += 1) {
      const seat = ((state.dealer + step) % 4) as Seat;
      for (;;) {
        const flowerIndex = hands[seat].findIndex(isFlower);
        if (flowerIndex < 0) break;
        const [flower] = hands[seat].splice(flowerIndex, 1);
        flowers[seat].push(flower);
        if (wall.length === 0) break;
        hands[seat].push(wall.pop() as TileId);
      }
    }
    for (let seat = 0; seat < 4; seat += 1) {
      expect(state.players[seat].hand).toEqual(sortTiles(hands[seat]));
      expect(state.players[seat].flowers).toEqual(sortTiles(flowers[seat]));
    }
    expect(state.wall).toEqual(wall);
    expect(state.players[0].hand.length + state.players[1].hand.length +
      state.players[2].hand.length + state.players[3].hand.length).toBe(53);
  });

  it("再过一局保留同一桌角色，重置比分则重新抽角色", () => {
    const ids = state.players.map((player) => player.characterId);
    const next = createNextHand(state, { seed: 8888 });
    expect(next.players.map((player) => player.characterId)).toEqual(ids);
    expect(next.opening).toBeDefined();
    expect(next.handNumber).toBe(2);
    const reset = resetToNewGame(state, 13579);
    expect(reset.handNumber).toBe(1);
    expect(reset.opening).toBeDefined();
    expect(validCharacterSet(reset.players.map((player) => player.characterId))).toBe(true);
    expect(reset.players.map((player) => player.characterId)).not.toEqual(ids);
  });

  it("旧版无 characterId 的存档按种子补齐角色并同步电脑名字", () => {
    const old = createGame({ seed: 4321, humanSeat: 0 });
    for (const player of old.players) {
      delete player.characterId;
      player.name = player.isHuman ? "你" : "电脑·小竹";
    }
    const migrated = ensurePlayerCharacters(old);
    const ids = migrated.players.map((player) => player.characterId);
    expect(validCharacterSet(ids)).toBe(true);
    expect(ids).toEqual(pickWaterMarginCharacters(old.seed));
    expect(migrated.players[0].name).toBe("你");
    for (let seat = 1; seat < 4; seat += 1) {
      expect(migrated.players[seat].name).toBe(characterName(ids[seat]));
    }
    expect(ensurePlayerCharacters(migrated)).toBe(migrated);
  });
});
