import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cardFaceFile, cardFaceUrl } from "../src/ui/cardAssets";
import { CardBack, PlayingCard } from "../src/ui/CardView";

// rank: 0=3 ... 7=10, 8=J, 9=Q, 10=K, 11=A, 12=2, 13=小王, 14=大王
const CARD_10_HEARTS = 7 * 4 + 1;
const CARD_A_SPADES = 11 * 4;
const CARD_J_HEARTS = 8 * 4 + 1;
const CARD_Q_SPADES = 9 * 4;
const CARD_K_DIAMONDS = 10 * 4 + 3;
const CARD_2_DIAMONDS = 12 * 4 + 3;
const CARD_SMALL_JOKER = 52;
const CARD_BIG_JOKER = 53;

function renderCard(card: number): string {
  return renderToStaticMarkup(createElement(PlayingCard, { card }));
}

describe("标准牌面素材", () => {
  it("牌号映射到标准牌面的文件名", () => {
    expect(cardFaceFile(0)).toBe("spades-3.webp");
    expect(cardFaceFile(CARD_10_HEARTS)).toBe("hearts-10.webp");
    expect(cardFaceFile(CARD_A_SPADES)).toBe("spades-a.webp");
    expect(cardFaceFile(CARD_J_HEARTS)).toBe("hearts-j.webp");
    expect(cardFaceFile(CARD_Q_SPADES)).toBe("spades-q.webp");
    expect(cardFaceFile(CARD_K_DIAMONDS)).toBe("diamonds-k.webp");
    expect(cardFaceFile(CARD_2_DIAMONDS)).toBe("diamonds-2.webp");
    expect(cardFaceFile(CARD_SMALL_JOKER)).toBe("joker-small.webp");
    expect(cardFaceFile(CARD_BIG_JOKER)).toBe("joker-big.webp");
  });

  it("54 张运行时 WebP 牌面都存在，包含四色 A–K 和大小王", () => {
    for (let card = 0; card < 54; card++) {
      const file = resolve(process.cwd(), "public/cards", cardFaceFile(card));
      expect(existsSync(file), `缺少 ${cardFaceFile(card)}`).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString("ascii"), `${cardFaceFile(card)} 不是 RIFF`).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii"), `${cardFaceFile(card)} 不是 WebP`).toBe("WEBP");
    }
  });

  it("54 张手机大角标牌面都已生成，且是 WebP", () => {
    for (let card = 0; card < 54; card++) {
      const file = resolve(process.cwd(), "public/cards/mobile", cardFaceFile(card));
      expect(existsSync(file), `缺少手机牌面 ${cardFaceFile(card)}`).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString("ascii"), `${cardFaceFile(card)} 不是 RIFF`).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii"), `${cardFaceFile(card)} 不是 WebP`).toBe("WEBP");
    }
  });

  it("原始 CC0 SVG 源文件仍保留，供重新导出不同尺寸使用", () => {
    for (let card = 0; card < 54; card++) {
      const source = resolve(
        process.cwd(),
        "public/cards",
        cardFaceFile(card).replace(/\.webp$/, ".svg"),
      );
      expect(existsSync(source), `缺少原始 SVG ${source}`).toBe(true);
    }
  });

  it("每张牌映射到的标准牌面文件都不同", () => {
    const files = Array.from({ length: 54 }, (_, card) => cardFaceFile(card));
    expect(new Set(files).size).toBe(54);
  });

  it("牌面 URL 使用当前 BASE_URL", () => {
    expect(cardFaceUrl(CARD_10_HEARTS, "/", "desktop")).toBe("/cards/hearts-10.webp?v=2");
    expect(cardFaceUrl(CARD_10_HEARTS, "/app/", "desktop")).toBe("/app/cards/hearts-10.webp?v=2");
    expect(cardFaceUrl(CARD_10_HEARTS, "/", "mobile")).toBe("/cards/mobile/hearts-10.webp?v=2");
    expect(cardFaceUrl(CARD_10_HEARTS, "/app/", "mobile")).toBe("/app/cards/mobile/hearts-10.webp?v=2");
  });
});

describe("标准牌面渲染", () => {
  it("10 和其他点数的牌面使用整张标准牌图，不再由代码拼点数", () => {
    const html = renderCard(CARD_10_HEARTS);
    expect(html).toContain('class="card-face"');
    expect(html).toContain("hearts-10.webp");
    expect(html).toContain('decoding="sync"');
    expect(html).toContain('aria-label="♥10"');
    expect(html).not.toContain("card-pip");
  });

  it("J/Q/K 分别是标准人物牌，大小王是 JOKER 牌", () => {
    expect(renderCard(CARD_J_HEARTS)).toContain("hearts-j.webp");
    expect(renderCard(CARD_Q_SPADES)).toContain("spades-q.webp");
    expect(renderCard(CARD_K_DIAMONDS)).toContain("diamonds-k.webp");
    expect(renderCard(CARD_SMALL_JOKER)).toContain("joker-small.webp");
    expect(renderCard(CARD_BIG_JOKER)).toContain("joker-big.webp");
  });

  it("悬停预选、锚点标记和待出牌状态使用独立样式", () => {
    const html = renderToStaticMarkup(
      createElement(PlayingCard, {
        card: CARD_10_HEARTS,
        interactive: true,
        preview: true,
        anchor: true,
      }),
    );
    expect(html).toContain("is-preview");
    expect(html).toContain("is-anchor");
    expect(html).not.toContain("is-selected");
    expect(html).toContain('aria-pressed="false"');
  });

  it("牌背使用 CSS 菱格，支持红蓝两色且不再保留文字标记", () => {
    const blue = renderToStaticMarkup(createElement(CardBack, { size: "xs" }));
    expect(blue).toContain("card--back");
    expect(blue).not.toContain("red");
    expect(blue).not.toContain("card-back-emblem");
    const red = renderToStaticMarkup(createElement(CardBack, { size: "xs", tone: "red" }));
    expect(red).toContain("card--back");
    expect(red).toContain("red");
  });
});
