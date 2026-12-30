import { describe, expect, it } from "vitest";
import {
  CITIES,
  MAX_LEVEL,
  MAX_ROUNDS,
  PROPERTY_TILES,
  STARTING_CASH,
  TILE_BY_INDEX,
  TILES,
  TILE_COUNT,
  cityOwnedGroup,
  netWorth,
  rentForTile,
  taxForCash,
  upgradeCostFor,
} from "../src/core/board";
import {
  MAJOR_ZONES,
  MAP_CELLS,
  mapGridBounds,
  tileMapPosition,
} from "../src/core/map";
import {
  buyProperty,
  canBuyTile,
  createGame,
  dismissCard,
  endTurn,
  rollDice,
  skipPurchase,
  upgradeProperty,
} from "../src/core/game";
import { cloneGame, placeCurrent } from "./helpers";

function fresh() {
  return createGame({ seed: 20261230, humanSeat: 0, humanCharacterId: "songjiang" });
}

describe("棋盘与八座名城", () => {
  it("28 格外环：4 个角点 + 8 城 × 3 处地标", () => {
    expect(TILES).toHaveLength(TILE_COUNT);
    expect(PROPERTY_TILES).toHaveLength(24);
    expect(CITIES).toHaveLength(8);
    expect(CITIES.map((city) => city.name)).toEqual([
      "长安",
      "洛阳",
      "燕京",
      "汴梁",
      "临安",
      "锦官城",
      "大理",
      "逻些",
    ]);
    expect(CITIES.map((city) => city.landmarks.length)).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);
    expect([0, 7, 14, 21].map((index) => TILE_BY_INDEX[index].kind)).toEqual([
      "start",
      "tax",
      "jail",
      "event",
    ]);
    expect(TILE_BY_INDEX[0].name).toBe("驿站");
    expect(TILE_BY_INDEX[7].name).toBe("税关");
    expect(TILE_BY_INDEX[14].name).toBe("监牢");
    expect(TILE_BY_INDEX[21].name).toBe("庙会");
    for (const tile of TILES) {
      expect(tile.name.length).toBeGreaterThan(0);
      expect(tile.glyph.length).toBeGreaterThan(0);
      expect(tile.description.length).toBeGreaterThan(8);
    }
    for (const city of CITIES) {
      for (const landmark of city.landmarks) {
        const tile = TILE_BY_INDEX[landmark.tile];
        expect(tile.kind).toBe("property");
        expect(tile.cityId).toBe(city.id);
        expect(tile.name).toBe(landmark.name);
        expect(tile.glyph).toBe(landmark.glyph);
        expect(landmark.feature.length).toBeGreaterThan(4);
        expect(landmark.description.length).toBeGreaterThan(10);
        expect(landmark.price).toBeGreaterThanOrEqual(1_000);
        expect(landmark.baseRent).toBeGreaterThan(0);
      }
      expect(city.specialty.length).toBeGreaterThan(4);
      expect(city.blurb.length).toBeGreaterThan(12);
    }
    const majors = CITIES.flatMap((city) => city.landmarks).filter((landmark) => landmark.major);
    expect(majors).toHaveLength(8);
    expect(CITIES.every((city) => city.landmarks.filter((landmark) => landmark.major).length === 1)).toBe(true);
    expect(TILE_BY_INDEX[1].price).toBe(1450);
    expect(TILE_BY_INDEX[2].price).toBe(1140);
  });

  it("固定不规则地图：28 格首尾相接、有转折，8 处 2×2 名胜景区不压道路", () => {
    expect(MAP_CELLS).toHaveLength(28);
    expect(new Set(MAP_CELLS.map((cell) => cell.tile)).size).toBe(28);
    expect(new Set(MAP_CELLS.map((cell) => `${cell.x},${cell.y}`)).size).toBe(28);
    expect(MAP_CELLS.map((cell) => cell.tile)).toEqual(
      Array.from({ length: TILE_COUNT }, (_, index) => index),
    );
    const cells = new Map(MAP_CELLS.map((cell) => [cell.tile, cell]));
    let turns = 0;
    for (let index = 0; index < TILE_COUNT; index += 1) {
      const previous = cells.get((index + TILE_COUNT - 1) % TILE_COUNT)!;
      const current = cells.get(index)!;
      const next = cells.get((index + 1) % TILE_COUNT)!;
      expect(Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y)).toBe(1);
      expect(Math.abs(next.x - current.x) + Math.abs(next.y - current.y)).toBe(1);
      if (
        current.x - previous.x !== next.x - current.x ||
        current.y - previous.y !== next.y - current.y
      ) {
        turns += 1;
      }
    }
    expect(turns).toBeGreaterThan(4);
    const bounds = mapGridBounds();
    expect(bounds.maxX - bounds.minX).toBeGreaterThanOrEqual(8);
    expect(bounds.maxY - bounds.minY).toBeGreaterThanOrEqual(4);

    const path = new Set(MAP_CELLS.map((cell) => `${cell.x},${cell.y}`));
    const claimed = new Set<string>();
    const zoneKeys = Object.keys(MAJOR_ZONES);
    expect(zoneKeys).toHaveLength(8);
    for (const tileKey of zoneKeys) {
      const tile = Number(tileKey);
      const landmark = TILE_BY_INDEX[tile];
      expect(landmark.kind).toBe("property");
      expect(
        CITIES.find((city) => city.id === landmark.cityId)?.landmarks.find(
          (item) => item.id === landmark.landmarkId,
        )?.major,
      ).toBe(true);
      const [bx, by] = MAJOR_ZONES[tileKey];
      const zone = [`${bx},${by}`, `${bx + 1},${by}`, `${bx},${by + 1}`, `${bx + 1},${by + 1}`];
      expect(zone.every((key) => !path.has(key) && !claimed.has(key))).toBe(true);
      for (const key of zone) claimed.add(key);
      // 景区必须贴着对应地标格，形成可读的“大块名胜区”。
      const adjacent = zone.some((key) => {
        const [zx, zy] = key.split(",").map(Number);
        const tileCell = tileMapPosition(tile);
        return Math.abs(zx - tileCell.x) <= 1 && Math.abs(zy - tileCell.y) <= 1;
      });
      expect(adjacent).toBe(true);
    }
  });
});

describe("开局与骰子移动", () => {
  it("四人开局：角色不重复、各持 30000 两、牌堆 16 张、人类先手", () => {
    const state = fresh();
    expect(state.players).toHaveLength(4);
    expect(new Set(state.players.map((player) => player.characterId)).size).toBe(4);
    expect(state.players.map((player) => player.cash)).toEqual([30000, 30000, 30000, 30000]);
    expect(state.players[0].isHuman).toBe(true);
    expect(state.players.slice(1).every((player) => !player.isHuman)).toBe(true);
    expect(state.players[0].characterId).toBe("songjiang");
    expect(state.current).toBe(0);
    expect(state.phase).toBe("await-roll");
    expect(state.eventDeck).toHaveLength(23);
    expect(new Set(state.eventDeck).size).toBe(23);
    expect(state.ownership).toEqual({});
  });

  it("同一 seed 的角色、牌堆与开局状态可复现", () => {
    const first = createGame({ seed: 99, difficulty: "hard", humanSeat: 0 });
    const second = createGame({ seed: 99, difficulty: "hard", humanSeat: 0 });
    expect(second.players.map((player) => player.characterId)).toEqual(
      first.players.map((player) => player.characterId),
    );
    expect(second.eventDeck).toEqual(first.eventDeck);
    expect(second.rngState).toBe(first.rngState);
  });

  it("掷骰沿外环逐格前进，并记录完整路径", () => {
    const state = placeCurrent(fresh(), 3);
    const next = rollDice(state, [1, 2]);
    expect(next.players[0].position).toBe(6);
    expect(next.lastRoll).toMatchObject({
      seat: 0,
      dice: [1, 2],
      total: 3,
      from: 3,
      to: 6,
      path: [4, 5, 6],
    });
    expect(next.lastRoll?.id).toBe(1);
    expect(next.nextRollId).toBe(2);
  });

  it("经过驿站领 3000 两，停在驿站再得 1500 两", () => {
    const passing = rollDice(placeCurrent(fresh(), 27), [1, 1]);
    expect(passing.players[0].position).toBe(1);
    expect(passing.players[0].cash).toBe(STARTING_CASH + 3000);

    const landing = rollDice(placeCurrent(fresh(), 26), [1, 1]);
    expect(landing.players[0].position).toBe(0);
    expect(landing.players[0].cash).toBe(STARTING_CASH + 3000 + 1500);
    expect(landing.phase).toBe("await-end");
  });

  it("非法点数被拒绝，非 await-roll 阶段不改变状态", () => {
    const state = fresh();
    expect(() => rollDice(state, [0, 7])).toThrow();
    const done = { ...state, phase: "await-end" as const };
    expect(rollDice(done, [1, 1])).toBe(done);
  });

  it("现银不足时无法进入购买阶段", () => {
    const state = placeCurrent(fresh(), 0);
    state.players[0].cash = 500;
    const next = rollDice(state, [1, 2]);
    expect(next.players[0].position).toBe(3);
    expect(next.pendingTile).toBeNull();
    expect(next.phase).toBe("await-end");
    expect(canBuyTile(next)).toBe(false);
  });
});

describe("置地、升级与过路费", () => {
  it("买地扣款并进入升级选择，可连续升级到名楼", () => {
    let state = rollDice(placeCurrent(fresh(), 0), [1, 2]);
    expect(state.phase).toBe("await-buy");
    expect(state.pendingTile).toBe(3);
    const price = TILE_BY_INDEX[3].price as number;
    state = buyProperty(state);
    expect(state.ownership["3"]).toEqual({ owner: 0, level: 1 });
    expect(state.players[0].cash).toBe(STARTING_CASH - price);
    expect(state.phase).toBe("await-upgrade");

    let guard = 0;
    while (state.phase === "await-upgrade" && guard < 6) {
      const level = state.ownership["3"].level;
      const cost = upgradeCostFor(3, level);
      const before = state.players[0].cash;
      state = upgradeProperty(state);
      expect(state.ownership["3"].level).toBe(level + 1);
      expect(state.players[0].cash).toBe(before - cost);
      guard += 1;
    }
    expect(state.ownership["3"].level).toBe(MAX_LEVEL);
    expect(state.phase).toBe("await-end");
    expect(state.players[0].cash).toBeGreaterThan(0);
  });

  it("放弃购买不扣款，也不占用地产", () => {
    let state = rollDice(placeCurrent(fresh(), 0), [1, 2]);
    state.players[0].cash = 1500;
    const skipped = skipPurchase(state);
    expect(skipped.ownership["3"]).toBeUndefined();
    expect(skipped.players[0].cash).toBe(1500);
    expect(skipped.phase).toBe("await-end");
    expect(skipped.pendingTile).toBeNull();
  });

  it("过路费按等级、城市组合翻倍，并支付给地主", () => {
    const base = placeCurrent(fresh(), 0);
    base.ownership["3"] = { owner: 1, level: 1 };
    const paid = rollDice(base, [1, 2]);
    const rent = rentForTile(base.ownership, 3);
    expect(rent).toBe(510);
    expect(paid.players[0].cash).toBe(STARTING_CASH - rent);
    expect(paid.players[1].cash).toBe(STARTING_CASH + rent);
    expect(paid.phase).toBe("await-end");

    const grouped = placeCurrent(fresh(), 0);
    grouped.ownership["1"] = { owner: 1, level: 1 };
    grouped.ownership["2"] = { owner: 1, level: 1 };
    grouped.ownership["3"] = { owner: 1, level: 1 };
    expect(cityOwnedGroup(grouped.ownership, "changan", 1)).toBe(true);
    expect(rentForTile(grouped.ownership, 3)).toBe(1020);
    const doubled = rollDice(grouped, [1, 2]);
    expect(doubled.players[0].cash).toBe(STARTING_CASH - 1020);

    const upgraded = placeCurrent(fresh(), 0);
    upgraded.ownership["3"] = { owner: 1, level: 2 };
    expect(rentForTile(upgraded.ownership, 3)).toBe(1530);
  });

  it("落在自己的地产可升级，名楼不再提示升级", () => {
    const own = placeCurrent(fresh(), 0);
    own.ownership["3"] = { owner: 0, level: 1 };
    const landed = rollDice(own, [1, 2]);
    expect(landed.phase).toBe("await-upgrade");
    expect(landed.pendingTile).toBe(3);

    const maxed = placeCurrent(fresh(), 0);
    maxed.ownership["3"] = { owner: 0, level: MAX_LEVEL };
    const visited = rollDice(maxed, [1, 2]);
    expect(visited.phase).toBe("await-end");
    expect(visited.pendingTile).toBeNull();
  });

  it("财神与衰神分别让收到的租金、支付的过路费 ×1.5", () => {
    const caishen = placeCurrent(fresh(), 0);
    caishen.ownership["3"] = { owner: 1, level: 1 };
    caishen.players[1].gods.caishen = 2;
    const withCaishen = rollDice(caishen, [1, 2]);
    expect(withCaishen.players[0].cash).toBe(STARTING_CASH - 770);
    expect(withCaishen.players[1].cash).toBe(STARTING_CASH + 770);
    expect(withCaishen.log.some((entry) => entry.text.includes("财神加成"))).toBe(true);

    const shuaishen = placeCurrent(fresh(), 0);
    shuaishen.ownership["3"] = { owner: 1, level: 1 };
    shuaishen.players[0].gods.shuaishen = 2;
    const withShuaishen = rollDice(shuaishen, [1, 2]);
    expect(withShuaishen.players[0].cash).toBe(STARTING_CASH - 770);
    expect(withShuaishen.log.some((entry) => entry.text.includes("衰神加价"))).toBe(true);

    const both = placeCurrent(fresh(), 0);
    both.ownership["3"] = { owner: 1, level: 1 };
    both.players[0].gods.shuaishen = 2;
    both.players[1].gods.caishen = 2;
    const stacked = rollDice(both, [1, 2]);
    expect(stacked.players[0].cash).toBe(STARTING_CASH - 1160);
    expect(stacked.players[1].cash).toBe(STARTING_CASH + 1160);
  });

  it("税关按现银一成纳税，监牢路过不罚", () => {
    const tax = rollDice(placeCurrent(fresh(), 5), [1, 1]);
    expect(tax.players[0].position).toBe(7);
    expect(tax.players[0].cash).toBe(STARTING_CASH - 3000);
    expect(tax.phase).toBe("await-end");

    const jail = rollDice(placeCurrent(fresh(), 12), [1, 1]);
    expect(jail.players[0].position).toBe(14);
    expect(jail.players[0].jailTurns).toBe(0);
    expect(jail.players[0].cash).toBe(STARTING_CASH);
    expect(jail.phase).toBe("await-end");
    expect(taxForCash(30000)).toBe(3000);
    expect(taxForCash(100)).toBe(500);
    expect(taxForCash(999999)).toBe(5000);
  });
});

describe("轮次、净资产与结算", () => {
  it("结束回合后轮到下一位，回到人类席位时轮次加一", () => {
    let state = fresh();
    state = endTurn({ ...state, phase: "await-end" });
    expect(state.current).toBe(1);
    expect(state.round).toBe(1);
    state = endTurn({ ...state, phase: "await-end" });
    state = endTurn({ ...state, phase: "await-end" });
    state = endTurn({ ...state, phase: "await-end" });
    expect(state.current).toBe(0);
    expect(state.round).toBe(2);
  });

  it("破产者被判出局并清空地产；最后一位未破产者获胜", () => {
    const state = placeCurrent(fresh(), 0);
    state.players[0].cash = 100;
    state.players[1].cash = STARTING_CASH;
    state.ownership["3"] = { owner: 1, level: 4 };
    state.players[2].bankrupt = true;
    state.players[2].cash = 0;
    state.players[3].bankrupt = true;
    state.players[3].cash = 0;
    const next = rollDice(state, [1, 2]);
    expect(next.players[0].bankrupt).toBe(true);
    expect(next.players[0].cash).toBe(0);
    expect(next.result?.kind).toBe("bankruptcy");
    expect(next.result?.winner).toBe(1);
    expect(next.phase).toBe("ended");
    expect(next.ownership["3"]).toEqual({ owner: 1, level: 4 });
  });

  it("现银不足时自动变卖地产（五成估值）再付过路费", () => {
    const state = placeCurrent(fresh(), 0);
    state.players[0].cash = 100;
    state.ownership["1"] = { owner: 0, level: 1 };
    state.ownership["3"] = { owner: 1, level: 1 };
    const next = rollDice(state, [1, 2]);
    expect(next.players[0].bankrupt).toBe(false);
    expect(next.players[0].cash).toBe(100 + 720 - 510);
    expect(next.ownership["1"]).toBeUndefined();
    expect(next.ownership["3"]).toEqual({ owner: 1, level: 1 });
  });

  it("达到最大轮数后按净资产选出胜者", () => {
    const state = fresh();
    state.round = MAX_ROUNDS;
    state.current = 3;
    state.phase = "await-end";
    state.ownership["1"] = { owner: 1, level: 4 };
    const ended = endTurn(state);
    expect(ended.result?.kind).toBe("rounds");
    expect(ended.phase).toBe("ended");
    expect(ended.result?.winner).toBe(
      ended.result?.ranking.slice().sort((a, b) => b.netWorth - a.netWorth)[0].seat,
    );
    expect(netWorth(ended, 1)).toBeGreaterThan(STARTING_CASH);
  });

  it("事件卡未处理完时不能结束回合；终局后动作不再生效", () => {
    const state = fresh();
    const cardState = { ...state, phase: "await-card" as const };
    expect(endTurn(cardState)).toBe(cardState);
    const ended = { ...state, phase: "ended" as const };
    expect(rollDice(ended)).toBe(ended);
    expect(endTurn(ended)).toBe(ended);
    expect(dismissCard(cardState)).toEqual(
      cloneGame({ ...cardState, pendingCard: null, phase: "await-end" }),
    );
  });
});
