import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { latestRiverTiles, riverCapacityFor, riverFitScaleFor } from "../src/ui/TileFace";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("牌河按区域换算行并挤掉最早弃牌", () => {
  it("1280×800：上下牌河一行 6 张，左右牌河两列 20 张", () => {
    expect(
      riverCapacityFor({ width: 371.2, height: 134, slotWidth: 54, slotHeight: 78, rowGap: 2, columnGap: 2 }),
    ).toBe(6);
    expect(
      riverCapacityFor({ width: 371.2, height: 132, slotWidth: 54, slotHeight: 78, rowGap: 2, columnGap: 2 }),
    ).toBe(6);
    expect(
      riverCapacityFor({ width: 160, height: 596, slotWidth: 78, slotHeight: 54, rowGap: 2, columnGap: 2 }),
    ).toBe(20);
  });

  it("390×844：上下牌河可多行，左右牌河单列可放 14 张", () => {
    expect(
      riverCapacityFor({ width: 178, height: 113.6, slotWidth: 24, slotHeight: 34, rowGap: 1, columnGap: 1 }),
    ).toBe(21);
    expect(
      riverCapacityFor({ width: 34, height: 368, slotWidth: 34, slotHeight: 24, rowGap: 1, columnGap: 1 }),
    ).toBe(14);
  });

  it("320×568：容量更小但全部牌槽仍在区域内", () => {
    expect(
      riverCapacityFor({ width: 120.2, height: 55, slotWidth: 19.71, slotHeight: 27.93, rowGap: 1, columnGap: 1 }),
    ).toBe(5);
    expect(
      riverCapacityFor({ width: 27.93, height: 158, slotWidth: 27.93, slotHeight: 19.71, rowGap: 1, columnGap: 1 }),
    ).toBe(7);
  });

  it("只保留最近能放下的牌，空间为零也至少保留最新一张", () => {
    const tiles = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(latestRiverTiles(tiles, 6)).toEqual([15, 16, 17, 18, 19, 20]);
    expect(latestRiverTiles(tiles, 20)).toEqual(tiles);
    expect(latestRiverTiles(tiles, 99)).toEqual(tiles);
    expect(riverCapacityFor({ width: 1, height: 1, slotWidth: 25, slotHeight: 25, rowGap: 1, columnGap: 1 })).toBe(1);
  });

  it("空间不足时先缩小牌槽放下全部弃牌", () => {
    const side = { width: 34, height: 368, slotWidth: 34, slotHeight: 24, rowGap: 1, columnGap: 1 };
    const sideScale = riverFitScaleFor({ ...side, tileCount: 18, minScale: 0.58 });
    expect(sideScale).toBeLessThan(1);
    expect(sideScale).toBeGreaterThan(0.79);
    expect(
      riverCapacityFor({
        ...side,
        slotWidth: side.slotWidth * sideScale,
        slotHeight: side.slotHeight * sideScale,
      }),
    ).toBeGreaterThanOrEqual(18);

    const top = { width: 371.2, height: 134, slotWidth: 54, slotHeight: 78, rowGap: 2, columnGap: 2 };
    const topScale = riverFitScaleFor({ ...top, tileCount: 15, minScale: 0.55 });
    expect(topScale).toBeGreaterThan(0.8);
    expect(topScale).toBeLessThanOrEqual(1);
    expect(
      riverCapacityFor({
        ...top,
        slotWidth: top.slotWidth * topScale,
        slotHeight: top.slotHeight * topScale,
      }),
    ).toBeGreaterThanOrEqual(15);
  });

  it("缩到最小仍放不下时，由调用方裁掉最早的弃牌", () => {
    const side = { width: 27.93, height: 158, slotWidth: 27.93, slotHeight: 19.71, rowGap: 1, columnGap: 1 };
    const minScale = 14 / 19.71;
    const scale = riverFitScaleFor({ ...side, tileCount: 18, minScale });
    expect(scale).toBeCloseTo(minScale, 5);
    expect(
      riverCapacityFor({
        ...side,
        slotWidth: side.slotWidth * scale,
        slotHeight: side.slotHeight * scale,
      }),
    ).toBeLessThan(18);
  });
});

describe("牌河组件与静态样式", () => {
  const face = read("src/ui/TileFace.tsx");
  const css = read("src/styles.css");
  const app = read("src/App.tsx");

  it("牌河只渲染最近能放下的牌，最新一张标记高亮、其余标记为旧牌", () => {
    expect(face).toContain("latestRiverTiles(tiles, capacity)");
    expect(face).toContain("useRiverLayout");
    expect(face).toContain("riverFitScaleFor");
    expect(face).toContain("--river-fit-scale");
    expect(face).toContain("显示最近");
    expect(face).toContain("is-river-latest");
    expect(face).toContain("is-river-old");
    expect(face).toContain("mj-river__slot");
  });

  it("四家牌河都是有界换行容器，空间不够时裁掉最早的弃牌", () => {
    expect(css).toContain("--river-central-left");
    expect(css).toContain("--river-central-right");
    expect(css).toContain("--river-side-top");
    expect(css).toContain("--river-side-bottom");
    expect(css).toContain("flex-wrap: wrap");
    expect(css).toContain("overflow: hidden");
    expect(css).toContain(".mj-table .mj-river__slot.is-river-old .mj-tile");
    expect(css).toContain(".mj-table .mj-river__slot.is-river-latest .mj-tile");
    expect(css).toContain("opacity: 0.58");
    expect(css).toContain("filter: brightness(0.62) saturate(0.55)");
  });

  it("人类副露单行居中，横屏侧家牌河在副露上方收口", () => {
    expect(css).toContain("width: max-content");
    expect(css).toContain("max-width: calc(100% - 4px)");
    expect(css).toContain("flex: 0 1 auto");
    expect(css).toContain("min-width: 0");
    expect(css).toContain("calc(var(--river-w) * var(--river-fit-scale, 1))");
    expect(css).toContain("calc(var(--river-h) * var(--river-fit-scale, 1))");
    expect(css).toContain(".mj-table.mj-table--has-meld");
    expect(css).toContain("--river-side-bottom: clamp(180px, 16.5vw, 192px)");
    expect(css).toContain("--river-side-bottom: 84px");
    expect(app).toContain("mj-table--has-meld");
  });
});
