import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createTileSet, type TileId } from "../src/core/tiles";
import { TileArt } from "../src/ui/TileArt";

describe("标准麻将牌面", () => {
  const tiles = [...new Set(createTileSet())];

  it("42 种牌都渲染内联 SVG 图形", () => {
    expect(tiles).toHaveLength(42);
    for (const tile of tiles) {
      const html = renderToStaticMarkup(<TileArt tile={tile} />);
      expect(html).toContain('<svg class="mj-tile-art"');
      expect(html).toMatch(/<(circle|rect|text|path|ellipse)/);
    }
  });

  it("万用数字 + 萬，筒用圆点阵，条用竹节/幺鸡，字牌用标准汉字", () => {
    expect(renderToStaticMarkup(<TileArt tile="5m" />)).toContain("萬");
    expect(renderToStaticMarkup(<TileArt tile="1p" />)).toContain("<circle");
    expect(renderToStaticMarkup(<TileArt tile="1s" />)).toContain("<ellipse");
    expect(renderToStaticMarkup(<TileArt tile="1z" />)).toContain("東");
    expect(renderToStaticMarkup(<TileArt tile="2z" />)).toContain("南");
    expect(renderToStaticMarkup(<TileArt tile="3z" />)).toContain("西");
    expect(renderToStaticMarkup(<TileArt tile="4z" />)).toContain("北");
    expect(renderToStaticMarkup(<TileArt tile="5z" />)).toContain("<rect");
    expect(renderToStaticMarkup(<TileArt tile="6z" />)).toContain("發");
    expect(renderToStaticMarkup(<TileArt tile="7z" />)).toContain("中");
    expect(renderToStaticMarkup(<TileArt tile="1f" />)).toContain("梅");
    expect(renderToStaticMarkup(<TileArt tile="8f" />)).toContain("冬");
  });

  it("筒子按点数使用蓝绿红传统排布，1 筒是花瓣环", () => {
    const one = renderToStaticMarkup(<TileArt tile="1p" />);
    expect((one.match(/<ellipse/g) ?? []).length).toBe(12);
    const two = renderToStaticMarkup(<TileArt tile="2p" />);
    expect((two.match(/<circle/g) ?? []).length).toBe(6);
    const nine = renderToStaticMarkup(<TileArt tile="9p" />);
    expect((nine.match(/<circle/g) ?? []).length).toBe(27);
  });

  it("条子使用竹节轮廓，7/8/9 条保持传统排布", () => {
    const two = renderToStaticMarkup(<TileArt tile="2s" />);
    expect((two.match(/<path/g) ?? []).length).toBe(2);
    const seven = renderToStaticMarkup(<TileArt tile="7s" />);
    expect((seven.match(/<path/g) ?? []).length).toBe(7);
    const eight = renderToStaticMarkup(<TileArt tile="8s" />);
    expect((eight.match(/<path/g) ?? []).length).toBe(8);
    const nine = renderToStaticMarkup(<TileArt tile="9s" />);
    expect((nine.match(/<path/g) ?? []).length).toBe(9);
  });

  it("八条上 W 下 M，而不是把上下两个图案对调", () => {
    const eight = renderToStaticMarkup(<TileArt tile="8s" />);
    // W 在上：竖竹中心 y=22，斜竹中心 y=23.5（斜竹偏低）；M 在下：竖竹中心 y=58，
    // 斜竹中心 y=56.5（斜竹偏高）。两个图案互为上下颠倒。
    expect(eight).toContain("translate(17 22)");
    expect(eight).toContain("translate(17 58)");
    expect(eight).toContain("translate(23.5 23.5)");
    expect(eight).toContain("translate(23.5 56.5)");
  });

  it("2–6、8 条竹节等高，7、9 条同高且单节略短", () => {
    const stickHeight = (tile: string) => {
      const html = renderToStaticMarkup(<TileArt tile={tile as TileId} />);
      const sticks = [
        ...html.matchAll(
          /data-bamboo-length="([\d.]+)" data-bamboo-angle="([-\d.]+)" data-bamboo-y="([-\d.]+)"/g,
        ),
      ]
        .map((match) => ({
          length: Number(match[1]),
          angle: Number(match[2]),
          y: Number(match[3]),
        }))
        .filter((stick) => Math.abs(stick.angle) < 0.01);
      expect(sticks.length).toBeGreaterThan(0);
      const top = Math.min(...sticks.map((stick) => stick.y - stick.length / 2));
      const bottom = Math.max(...sticks.map((stick) => stick.y + stick.length / 2));
      return {
        top,
        bottom,
        height: bottom - top,
        lengths: [...new Set(sticks.map((stick) => stick.length))],
      };
    };

    for (const tile of ["2s", "3s", "4s", "5s", "6s", "8s"]) {
      const metrics = stickHeight(tile);
      expect(metrics.top).toBeCloseTo(10);
      expect(metrics.bottom).toBeCloseTo(70);
      expect(metrics.lengths).toEqual([24]);
    }
    for (const tile of ["7s", "9s"]) {
      const metrics = stickHeight(tile);
      expect(metrics.top).toBeCloseTo(7);
      expect(metrics.bottom).toBeCloseTo(73);
      expect(metrics.lengths).toEqual([18]);
    }
  });

  it("花牌显示编号和植物纹样，并在语义标记中保留花名", () => {
    const plum = renderToStaticMarkup(<TileArt tile="1f" />);
    expect(plum).toContain('data-flower="梅"');
    expect(plum).toContain(">1</text>");
    const winter = renderToStaticMarkup(<TileArt tile="8f" />);
    expect(winter).toContain('data-flower="冬"');
    expect(winter).toContain(">四</text>");
  });
});
