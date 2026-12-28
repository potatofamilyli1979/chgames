import { describe, expect, it } from "vitest";
import {
  chiSequencesFor,
  countTiles,
  createTileSet,
  fromGbTileId,
  seatWind,
  sortTiles,
  tileName,
  toGbTileId,
  turnDistance,
  windName,
  windTile,
} from "../src/core/tiles";
import { nextRandom, shuffleWithState } from "../src/core/rng";

describe("牌与牌桌基础", () => {
  it("国标牌组为 144 张：数牌 108、字牌 28、花牌 8", () => {
    const tiles = createTileSet();
    expect(tiles).toHaveLength(144);
    const counts = countTiles(tiles);
    expect([...counts.values()].filter((count) => count === 4)).toHaveLength(34);
    expect([...counts.values()].filter((count) => count === 1)).toHaveLength(8);
    expect(tiles.filter((tile) => tile.endsWith("z"))).toHaveLength(28);
    expect(tiles.filter((tile) => tile.endsWith("f"))).toHaveLength(8);
    expect(tiles.filter((tile) => tile.endsWith("m"))).toHaveLength(36);
    expect(tiles.filter((tile) => tile.endsWith("p"))).toHaveLength(36);
    expect(tiles.filter((tile) => tile.endsWith("s"))).toHaveLength(36);
  });

  it("排序、牌名与风的顺序一致", () => {
    expect(sortTiles(["9s", "1z", "5p", "1m", "3f", "7z"])).toEqual([
      "1m",
      "5p",
      "9s",
      "1z",
      "7z",
      "3f",
    ]);
    expect(tileName("1m")).toBe("一万");
    expect(tileName("9p")).toBe("九筒");
    expect(tileName("7z")).toBe("中");
    expect(tileName("3f")).toBe("竹花");
    expect(windName(0)).toBe("东");
    expect(windTile(2)).toBe("3z");
  });

  it("吃到 3、4、5 时只给合法顺子", () => {
    expect(chiSequencesFor("3m").map((sequence) => sequence.join(","))).toEqual([
      "1m,2m,3m",
      "2m,3m,4m",
      "3m,4m,5m",
    ]);
    expect(chiSequencesFor("1z")).toEqual([]);
    expect(chiSequencesFor("9s")).toEqual([["7s", "8s", "9s"]]);
  });

  it("庄家为东，门风按座位顺延", () => {
    expect([0, 1, 2, 3].map((seat) => seatWind(seat, 0))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((seat) => seatWind(seat, 2))).toEqual([2, 3, 0, 1]);
    expect(turnDistance(3, 0)).toBe(1);
    expect(turnDistance(0, 3)).toBe(3);
  });

  it("与开源计番库牌编号互转", () => {
    expect(toGbTileId("1m")).toBe(1);
    expect(toGbTileId("9s")).toBe(18);
    expect(toGbTileId("5p")).toBe(23);
    expect(toGbTileId("7z")).toBe(34);
    expect(toGbTileId("8f")).toBe(42);
    expect(fromGbTileId(23)).toBe("5p");
    expect(fromGbTileId(42)).toBe("8f");
    expect(fromGbTileId(99)).toBeNull();
  });

  it("洗牌可复现，同一 seed 得到同一牌墙", () => {
    const a = shuffleWithState(createTileSet(), 123456);
    const b = shuffleWithState(createTileSet(), 123456);
    const c = shuffleWithState(createTileSet(), 123457);
    expect(a.items).toEqual(b.items);
    expect(a.state).toBe(b.state);
    expect(a.items).not.toEqual(c.items);
    expect(a.items).toHaveLength(144);
    expect(a.items.slice().sort()).toEqual(createTileSet().slice().sort());
  });

  it("xorshift 状态永不为零", () => {
    let state = 0;
    for (let i = 0; i < 100; i += 1) {
      const next = nextRandom(state);
      expect(next.value).toBeGreaterThanOrEqual(0);
      expect(next.value).toBeLessThan(1);
      expect(next.state).not.toBe(0);
      state = next.state;
    }
  });
});
