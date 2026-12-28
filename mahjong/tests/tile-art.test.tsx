import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createTileSet } from "../src/core/tiles";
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

  it("花牌显示编号和植物纹样，并在语义标记中保留花名", () => {
    const plum = renderToStaticMarkup(<TileArt tile="1f" />);
    expect(plum).toContain('data-flower="梅"');
    expect(plum).toContain(">1</text>");
    const winter = renderToStaticMarkup(<TileArt tile="8f" />);
    expect(winter).toContain('data-flower="冬"');
    expect(winter).toContain(">四</text>");
  });
});
