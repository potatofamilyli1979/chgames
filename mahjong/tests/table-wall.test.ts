import { describe, expect, it } from "vitest";
import { TOTAL_TILES } from "../src/core/tiles";
import { WALL_SIDE_CAPACITY, wallStats } from "../src/ui/TableWall";

describe("牌墙真实计数与两侧显示截断", () => {
  it("全副牌固定 144 张，已抓 = 144 − 未抓", () => {
    expect(TOTAL_TILES).toBe(144);
    expect(WALL_SIDE_CAPACITY).toBe(20);
    const stats = wallStats(80);
    expect(stats.total).toBe(144);
    expect(stats.remaining).toBe(80);
    expect(stats.drawn).toBe(64);
    expect(stats.stacks).toBe(40);
  });

  it("剩 80 张 = 40 摞，正好左右各 20 摞，没有隐藏", () => {
    const stats = wallStats(80);
    expect(stats).toEqual({
      total: 144,
      drawn: 64,
      remaining: 80,
      stacks: 40,
      displayed: 40,
      sideA: 20,
      sideB: 20,
      hidden: 0,
    });
  });

  it("每抓 2 张少 1 摞；最后单张也计 1 摞", () => {
    expect(wallStats(79).stacks).toBe(40);
    expect(wallStats(78).stacks).toBe(39);
    expect(wallStats(77).stacks).toBe(39);
    expect(wallStats(3).stacks).toBe(2);
    expect(wallStats(2).stacks).toBe(1);
    expect(wallStats(1).stacks).toBe(1);
    expect(wallStats(0).stacks).toBe(0);
    expect(wallStats(0).drawn).toBe(144);
  });

  it("剩 78 张 = 39 摞，第一组先减到 19 摞，第二组保持 20 摞", () => {
    const stats = wallStats(78);
    expect(stats.stacks).toBe(39);
    expect(stats.displayed).toBe(39);
    expect(stats.sideA).toBe(19);
    expect(stats.sideB).toBe(20);
    expect(stats.hidden).toBe(0);
  });

  it("牌墙先从一组抓到空，再开始减少另一组", () => {
    expect(wallStats(80)).toMatchObject({ sideA: 20, sideB: 20 });
    expect(wallStats(78)).toMatchObject({ sideA: 19, sideB: 20 });
    expect(wallStats(42)).toMatchObject({ sideA: 1, sideB: 20 });
    expect(wallStats(40)).toMatchObject({ sideA: 0, sideB: 20 });
    expect(wallStats(38)).toMatchObject({ sideA: 0, sideB: 19 });
    expect(wallStats(2)).toMatchObject({ sideA: 0, sideB: 1 });
  });

  it("超过 40 摞时每侧最多显示 20 摞，超出部分隐藏", () => {
    const stats = wallStats(91);
    expect(stats.stacks).toBe(46);
    expect(stats.displayed).toBe(40);
    expect(stats.sideA).toBe(20);
    expect(stats.sideB).toBe(20);
    expect(stats.hidden).toBe(6);
    // 抓走牌后从 46 摞一路降回 40 摞，隐藏的 6 摞逐步恢复显示。
    expect(wallStats(90).stacks).toBe(45);
    expect(wallStats(90).displayed).toBe(40);
    expect(wallStats(82).stacks).toBe(41);
    expect(wallStats(82).displayed).toBe(40);
    expect(wallStats(80).displayed).toBe(40);
    expect(wallStats(80).hidden).toBe(0);
    expect(wallStats(79).displayed).toBe(40);
  });

  it("按屏幕计算的容量截断，但仍报告真实剩余摞数", () => {
    const stats = wallStats(89, 7);
    expect(stats.stacks).toBe(45);
    expect(stats.displayed).toBe(14);
    expect(stats.sideA).toBe(7);
    expect(stats.sideB).toBe(7);
    expect(stats.hidden).toBe(31);

    const small = wallStats(13, 4);
    expect(small.stacks).toBe(7);
    expect(small.displayed).toBe(7);
    expect(small.sideA).toBe(3);
    expect(small.sideB).toBe(4);
    expect(small.hidden).toBe(0);
  });
});
