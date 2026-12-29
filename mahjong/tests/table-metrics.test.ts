import { describe, expect, it } from "vitest";
import {
  PORTRAIT_WALL_GAP,
  ROBOT_TILE_RATIO,
  WALL_SIDE_CAPACITY,
  tableMetricsFor,
} from "../src/ui/tableMetrics";

describe("机器手牌与牌墙的共享尺寸", () => {
  it("横屏 1280×800：对家手牌 14 张长边约 58.6px，牌墙每侧最多 20 摞", () => {
    const metrics = tableMetricsFor(1280, 800);
    expect(metrics.orientation).toBe("landscape");
    expect(metrics.long).toBeCloseTo((860 - 39) / 14, 4);
    expect(metrics.short).toBeCloseTo(metrics.long * ROBOT_TILE_RATIO, 4);
    expect(metrics.capacity).toBe(WALL_SIDE_CAPACITY);
  });

  it("竖屏 390×844：长边约 22.5px，牌墙旋转后短边约 10.5px", () => {
    const metrics = tableMetricsFor(390, 844);
    expect(metrics.orientation).toBe("portrait");
    // 13/14 张时使用 crowded 容器；11 张时若仍用同一尺寸会撑破收窄后的容器，
    // 所以取 crowded 与 11 张两种约束中更小的一个。
    expect(metrics.long).toBeCloseTo(
      Math.min((330 - 13) / 14, (390 - 132 - 10) / 11),
      4,
    );
    expect(metrics.short).toBeCloseTo(metrics.long * ROBOT_TILE_RATIO, 4);
    // 竖屏牌墙一排的宽度按 20 摞的短边计算，仍能放下。
    expect(20 * metrics.short + 19 * PORTRAIT_WALL_GAP).toBeLessThanOrEqual(390 - 50);
    expect(metrics.capacity).toBe(WALL_SIDE_CAPACITY);
  });

  it("320×568 与 768×1024 的竖屏尺寸随宽度变化，并保证 11 张不溢出", () => {
    const narrow = tableMetricsFor(320, 568);
    expect(narrow.long).toBeCloseTo(
      Math.min((260 - 13) / 14, (320 - 132 - 10) / 11),
      4,
    );
    expect(narrow.capacity).toBe(WALL_SIDE_CAPACITY);

    const wide = tableMetricsFor(768, 1024);
    expect(wide.long).toBe(26);
    expect(wide.capacity).toBe(WALL_SIDE_CAPACITY);

    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [390, 844],
    ]) {
      const metrics = tableMetricsFor(width, height);
      expect(11 * metrics.long + 10).toBeLessThanOrEqual(width - 132 + 0.001);
    }
  });

  it("矮横屏牌墙放不下时按高度减少摞数，不缩小牌", () => {
    const s320 = tableMetricsFor(568, 320);
    expect(s320.orientation).toBe("landscape");
    expect(s320.long).toBe(26);
    expect(s320.capacity).toBeLessThan(WALL_SIDE_CAPACITY);
    expect(s320.capacity).toBe(Math.floor((320 - 104 + 2) / (s320.short + 2)));

    const s375 = tableMetricsFor(667, 375);
    expect(s375.capacity).toBeLessThan(WALL_SIDE_CAPACITY);
    const s390 = tableMetricsFor(844, 390);
    expect(s390.capacity).toBe(WALL_SIDE_CAPACITY);
  });

  it("桌面高度足够时容量上限恒为 20，不会超过两侧总上限", () => {
    for (const [width, height] of [
      [1024, 768],
      [1280, 800],
      [768, 1024],
      [390, 844],
    ]) {
      const metrics = tableMetricsFor(width, height);
      expect(metrics.capacity).toBeLessThanOrEqual(WALL_SIDE_CAPACITY);
      expect(metrics.capacity).toBeGreaterThanOrEqual(1);
    }
  });
});
