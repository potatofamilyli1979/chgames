import { describe, expect, it } from "vitest";
import {
  ACTIVE_CITY,
  CITIES,
  CORNER_TILE_INDICES,
  MAJOR_LANDMARK_IDS,
  MAX_LEVEL,
  PLAYABLE_CITIES,
  PROPERTY_TILE_COUNT,
  PROPERTY_TILES,
  STARTING_CASH,
  START_LANDING_BONUS,
  START_SALARY,
  TILE_BY_INDEX,
  TILES,
  TILE_COUNT,
  WARD_BY_ID,
  WARD_COUNT,
  WARD_SIZE,
  ownedCountInWard,
  rentForTile,
  taxForCash,
  upgradeCostFor,
  wardOwnedGroup,
  wardOfTile,
} from "../src/core/board";
import {
  MAJOR_ZONES,
  MAP_CELLS,
  SITE_CELLS,
  mapGridBounds,
  siteMapPosition,
  tileMapPosition,
} from "../src/core/map";
import {
  buyProperty,
  canBuyTile,
  canUpgradeTile,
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

describe("长安 48 格棋盘与十一街坊", () => {
  it("48 格 = 4 个角点 + 11 坊 × 4 处长安地标", () => {
    expect(TILE_COUNT).toBe(48);
    expect(TILES).toHaveLength(48);
    expect(PROPERTY_TILE_COUNT).toBe(44);
    expect(PROPERTY_TILES).toHaveLength(44);
    expect(CORNER_TILE_INDICES).toEqual([0, 13, 26, 39]);
    expect([...CORNER_TILE_INDICES].map((index) => TILE_BY_INDEX[index].kind)).toEqual([
      "start",
      "tax",
      "jail",
      "event",
    ]);
    expect(TILE_BY_INDEX[0].name).toBe("驿站");
    expect(TILE_BY_INDEX[13].name).toBe("税关");
    expect(TILE_BY_INDEX[26].name).toBe("监牢");
    expect(TILE_BY_INDEX[39].name).toBe("庙会");

    expect(CITIES).toHaveLength(8);
    expect(PLAYABLE_CITIES).toHaveLength(1);
    expect(PLAYABLE_CITIES[0].id).toBe("changan");
    expect(ACTIVE_CITY.playable).toBe(true);
    expect(ACTIVE_CITY.wards).toHaveLength(WARD_COUNT);
    expect(ACTIVE_CITY.wards.every((ward) => ward.landmarks.length === WARD_SIZE)).toBe(true);
    expect(ACTIVE_CITY.landmarks).toHaveLength(44);
    expect(CITIES.filter((city) => !city.playable).every((city) => city.landmarks.length === 0)).toBe(true);

    for (const tile of TILES) {
      expect(tile.name.length).toBeGreaterThan(0);
      expect(tile.glyph.length).toBe(1);
      expect(tile.description.length).toBeGreaterThan(8);
    }
    const propertyTiles = new Set(PROPERTY_TILES.map((tile) => tile.index));
    for (const landing of ACTIVE_CITY.landmarks) {
      expect(propertyTiles.has(landing.tile)).toBe(true);
      const tile = TILE_BY_INDEX[landing.tile];
      expect(tile.kind).toBe("property");
      expect(tile.cityId).toBe("changan");
      expect(tile.wardId).toBe(landing.wardId);
      expect(tile.name).toBe(landing.name);
      expect(tile.glyph).toBe(landing.glyph);
      expect(tile.landmarkId).toBe(landing.id);
      expect(landing.feature.length).toBeGreaterThan(4);
      expect(landing.description.length).toBeGreaterThan(10);
      expect(landing.price).toBeGreaterThan(0);
      expect(landing.baseRent).toBeGreaterThan(0);
      expect(TILE_BY_INDEX[landing.tile].buildingType).toBe(landing.buildingType);
    }
    const majors = ACTIVE_CITY.landmarks.filter((landmark) => landmark.major);
    expect(majors).toHaveLength(8);
    expect(MAJOR_LANDMARK_IDS.size).toBe(8);
    expect(TILE_BY_INDEX[1].major).toBe(true);
    expect(TILE_BY_INDEX[2].major).not.toBe(true);

    // 11 坊沿环线每坊连续 4 格，且与 0/13/26/39 四个特殊格错开。
    const chunks = ACTIVE_CITY.wards.map((ward) => ward.landmarks.map((landmark) => landmark.tile));
    expect(chunks).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10, 11, 12],
      [14, 15, 16, 17],
      [18, 19, 20, 21],
      [22, 23, 24, 25],
      [27, 28, 29, 30],
      [31, 32, 33, 34],
      [35, 36, 37, 38],
      [40, 41, 42, 43],
      [44, 45, 46, 47],
    ]);
    expect(wardOfTile(3)?.name).toBe("曲江坊");
    expect(wardOfTile(14)?.name).toBe("西市坊");
    expect(wardOfTile(0)).toBeNull();

    expect(TILE_BY_INDEX[1].price).toBe(1020);
    expect(TILE_BY_INDEX[2].price).toBe(730);
    expect(TILE_BY_INDEX[40].price).toBe(1930);
    expect(TILE_BY_INDEX[1].baseRent).toBe(410);
  });

  it("固定不规则地图：48 格首尾相接、有切角与内凹，8 处 2×2 名胜景区不压道路", () => {
    expect(MAP_CELLS).toHaveLength(48);
    expect(new Set(MAP_CELLS.map((cell) => cell.tile)).size).toBe(48);
    expect(new Set(MAP_CELLS.map((cell) => `${cell.x},${cell.y}`)).size).toBe(48);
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

    // 四个角点是切角后的格子，外轮廓为 14×10，右侧有一处内凹。
    expect(tileMapPosition(0)).toEqual({ x: 1, y: 1 });
    expect(tileMapPosition(13)).toEqual({ x: 12, y: 1 });
    expect(tileMapPosition(26)).toEqual({ x: 12, y: 8 });
    expect(tileMapPosition(39)).toEqual({ x: 1, y: 8 });
    expect(cells.get(16)).toEqual({ tile: 16, x: 13, y: 3 });
    expect(cells.get(18)).toEqual({ tile: 18, x: 11, y: 3 });
    expect(cells.get(20)).toEqual({ tile: 20, x: 11, y: 5 });
    const xs = MAP_CELLS.map((cell) => cell.x);
    const ys = MAP_CELLS.map((cell) => cell.y);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBe(13);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(9);

    const bounds = mapGridBounds();
    expect(bounds.minX).toBeLessThanOrEqual(-1);
    expect(bounds.maxX).toBeGreaterThanOrEqual(15);
    expect(bounds.minY).toBeLessThanOrEqual(-1);
    expect(bounds.maxY).toBeGreaterThanOrEqual(10);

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
      const adjacent = zone.some((key) => {
        const [zx, zy] = key.split(",").map(Number);
        const tileCell = tileMapPosition(tile);
        return Math.abs(zx - tileCell.x) <= 1 && Math.abs(zy - tileCell.y) <= 1;
      });
      expect(adjacent).toBe(true);
    }
    expect(new Set(zoneKeys.map(Number))).toEqual(new Set(ACTIVE_CITY.landmarks.filter((item) => item.major).map((item) => item.tile)));
  });

  it("48 块路边地块：每格都紧邻道路，建筑、招牌和景区都不压在道路上", () => {
    expect(SITE_CELLS).toHaveLength(48);
    expect(new Set(SITE_CELLS.map((cell) => cell.tile)).size).toBe(48);
    expect(new Set(SITE_CELLS.map((cell) => `${cell.x},${cell.y}`)).size).toBe(48);
    expect(SITE_CELLS.map((cell) => cell.tile)).toEqual(
      Array.from({ length: 48 }, (_, index) => index),
    );
    const road = new Set(MAP_CELLS.map((cell) => `${cell.x},${cell.y}`));
    const zoneCells = new Set<string>();
    for (const [bx, by] of Object.values(MAJOR_ZONES)) {
      for (const dx of [0, 1]) {
        for (const dy of [0, 1]) zoneCells.add(`${bx + dx},${by + dy}`);
      }
    }
    for (const site of SITE_CELLS) {
      const roadPosition = tileMapPosition(site.tile);
      expect(Math.abs(site.x - roadPosition.x) + Math.abs(site.y - roadPosition.y)).toBe(1);
      expect(road.has(`${site.x},${site.y}`)).toBe(false);
      expect(zoneCells.has(`${site.x},${site.y}`)).toBe(false);
      expect(siteMapPosition(site.tile)).toEqual({ x: site.x, y: site.y });
    }
  });
});

describe("开局与骰子移动", () => {
  it("四人开局：角色不重复、各持 30000 两、牌堆 23 张、人类先手", () => {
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

  it("掷骰沿 48 格环线逐格前进，并记录完整路径", () => {
    const state = placeCurrent(fresh(), 0);
    const next = rollDice(state, [1, 2]);
    expect(next.players[0].position).toBe(3);
    expect(next.lastRoll).toMatchObject({
      seat: 0,
      dice: [1, 2],
      total: 3,
      from: 0,
      to: 3,
      path: [1, 2, 3],
    });
    expect(next.lastRoll?.id).toBe(1);
    expect(next.nextRollId).toBe(2);
  });

  it("经过驿站领 3000 两，停在驿站再得 1500 两", () => {
    const passing = rollDice(placeCurrent(fresh(), 47), [1, 1]);
    expect(passing.players[0].position).toBe(1);
    expect(passing.players[0].cash).toBe(STARTING_CASH + START_SALARY);

    const landing = rollDice(placeCurrent(fresh(), 46), [1, 1]);
    expect(landing.players[0].position).toBe(0);
    expect(landing.players[0].cash).toBe(STARTING_CASH + START_SALARY + START_LANDING_BONUS);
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
    const next = rollDice(state, [1, 1]);
    expect(next.players[0].position).toBe(2);
    expect(next.pendingTile).toBeNull();
    expect(next.phase).toBe("await-end");
    expect(canBuyTile(next)).toBe(false);
  });
});

describe("置地、升级与过路费", () => {
  it("一次停留只能做一个动作：买地后本回合不能再升级，再来才升一级", () => {
    let state = rollDice(placeCurrent(fresh(), 0), [1, 2]);
    expect(state.phase).toBe("await-buy");
    expect(state.pendingTile).toBe(3);
    const price = TILE_BY_INDEX[3].price as number;
    state = buyProperty(state);
    expect(state.ownership["3"]).toEqual({ owner: 0, level: 1 });
    expect(state.players[0].cash).toBe(STARTING_CASH - price);
    // 刚买下：本次停留只能结束，不能立刻升级，也不能连续升级。
    expect(state.phase).toBe("await-end");
    expect(state.pendingTile).toBeNull();
    expect(canUpgradeTile(state)).toBe(false);
    expect(upgradeProperty(state)).toBe(state);

    // 每次重新走到自己的地产，最多升一级，升完必须结束。
    let landings = 0;
    while (state.ownership["3"].level < MAX_LEVEL) {
      state = rollDice(placeCurrent(state, 0), [1, 2]);
      expect(state.phase).toBe("await-upgrade");
      expect(state.pendingTile).toBe(3);
      const level = state.ownership["3"].level;
      const cost = upgradeCostFor(3, level);
      const before = state.players[0].cash;
      state = upgradeProperty(state);
      expect(state.ownership["3"].level).toBe(level + 1);
      expect(state.players[0].cash).toBe(before - cost);
      expect(state.phase).toBe("await-end");
      expect(state.pendingTile).toBeNull();
      expect(canUpgradeTile(state)).toBe(false);
      expect(upgradeProperty(state)).toBe(state);
      landings += 1;
    }
    expect(landings).toBe(MAX_LEVEL - 1);
    expect(state.ownership["3"].level).toBe(MAX_LEVEL);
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

  it("购地集齐一坊四处时写入街坊翻倍提示", () => {
    let state = placeCurrent(fresh(), 0);
    state.ownership["1"] = { owner: 0, level: 1 };
    state.ownership["2"] = { owner: 0, level: 1 };
    state.ownership["4"] = { owner: 0, level: 1 };
    state = buyProperty(rollDice(state, [1, 2]));
    expect(state.ownership["3"]).toEqual({ owner: 0, level: 1 });
    expect(wardOwnedGroup(state.ownership, "qujiang", 0)).toBe(true);
    expect(state.log.some((entry) => entry.text.includes("曲江坊四处地标"))).toBe(true);
  });

  it("过路费按等级、街坊组合翻倍，并支付给地主", () => {
    const base = placeCurrent(fresh(), 0);
    base.ownership["3"] = { owner: 1, level: 1 };
    const paid = rollDice(base, [1, 2]);
    const rent = rentForTile(base.ownership, 3);
    expect(rent).toBe(440);
    expect(paid.players[0].cash).toBe(STARTING_CASH - rent);
    expect(paid.players[1].cash).toBe(STARTING_CASH + rent);
    expect(paid.phase).toBe("await-end");

    const partial = placeCurrent(fresh(), 0);
    partial.ownership["1"] = { owner: 1, level: 1 };
    partial.ownership["2"] = { owner: 1, level: 1 };
    partial.ownership["3"] = { owner: 1, level: 1 };
    expect(wardOwnedGroup(partial.ownership, "qujiang", 1)).toBe(false);
    expect(ownedCountInWard(partial.ownership, "qujiang", 1)).toBe(3);
    expect(rentForTile(partial.ownership, 3)).toBe(440);

    const grouped = placeCurrent(fresh(), 0);
    grouped.ownership["1"] = { owner: 1, level: 1 };
    grouped.ownership["2"] = { owner: 1, level: 1 };
    grouped.ownership["3"] = { owner: 1, level: 1 };
    grouped.ownership["4"] = { owner: 1, level: 1 };
    expect(wardOwnedGroup(grouped.ownership, "qujiang", 1)).toBe(true);
    expect(rentForTile(grouped.ownership, 3)).toBe(880);
    const doubled = rollDice(grouped, [1, 2]);
    expect(doubled.players[0].cash).toBe(STARTING_CASH - 880);

    const upgraded = placeCurrent(fresh(), 0);
    upgraded.ownership["3"] = { owner: 1, level: 2 };
    expect(rentForTile(upgraded.ownership, 3)).toBe(1320);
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
    expect(withCaishen.players[0].cash).toBe(STARTING_CASH - 660);
    expect(withCaishen.players[1].cash).toBe(STARTING_CASH + 660);
    expect(withCaishen.log.some((entry) => entry.text.includes("财神加成"))).toBe(true);

    const shuaishen = placeCurrent(fresh(), 0);
    shuaishen.ownership["3"] = { owner: 1, level: 1 };
    shuaishen.players[0].gods.shuaishen = 2;
    const withShuaishen = rollDice(shuaishen, [1, 2]);
    expect(withShuaishen.players[0].cash).toBe(STARTING_CASH - 660);
    expect(withShuaishen.log.some((entry) => entry.text.includes("衰神加价"))).toBe(true);

    const both = placeCurrent(fresh(), 0);
    both.ownership["3"] = { owner: 1, level: 1 };
    both.players[0].gods.shuaishen = 2;
    both.players[1].gods.caishen = 2;
    const stacked = rollDice(both, [1, 2]);
    expect(stacked.players[0].cash).toBe(STARTING_CASH - 990);
    expect(stacked.players[1].cash).toBe(STARTING_CASH + 990);
  });

  it("税关按现银两成纳税、不设上限，监牢路过不罚", () => {
    const tax = rollDice(placeCurrent(fresh(), 11), [1, 1]);
    expect(tax.players[0].position).toBe(13);
    expect(tax.players[0].cash).toBe(STARTING_CASH - 6000);
    expect(tax.phase).toBe("await-end");

    const jail = rollDice(placeCurrent(fresh(), 24), [1, 1]);
    expect(jail.players[0].position).toBe(26);
    expect(jail.players[0].jailTurns).toBe(0);
    expect(jail.players[0].cash).toBe(STARTING_CASH);
    expect(jail.phase).toBe("await-end");
    expect(taxForCash(30000)).toBe(6000);
    expect(taxForCash(100)).toBe(500);
    expect(taxForCash(100000)).toBe(20000);
    expect(taxForCash(999999)).toBe(200000);
  });
});

describe("轮次、破产与终局", () => {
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
    expect(next.players[0].cash).toBe(170);
    expect(next.ownership["1"]).toBeUndefined();
    expect(next.ownership["3"]).toEqual({ owner: 1, level: 1 });
  });

  it("没有轮数上限：过了第 24 轮仍继续，不会按轮数结算", () => {
    const state = fresh();
    state.round = 24;
    state.current = 3;
    state.phase = "await-end";
    const next = endTurn(state);
    expect(next.result).toBeNull();
    expect(next.phase).toBe("await-roll");
    expect(next.current).toBe(0);
    expect(next.round).toBe(25);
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
