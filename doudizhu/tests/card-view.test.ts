import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PIP_LAYOUTS,
  cardFaceKind,
  pipCountForRank,
  pipPositionsForRank,
} from "../src/ui/cardFace";
import { PlayingCard } from "../src/ui/CardView";

// rank: 0=3 ... 7=10, 8=J, 9=Q, 10=K, 11=A, 12=2, 13=小王, 14=大王
const CARD_10_HEARTS = 7 * 4 + 1;
const CARD_A_SPADES = 11 * 4;
const CARD_J_HEARTS = 8 * 4 + 1;
const CARD_Q_SPADES = 9 * 4;
const CARD_K_DIAMONDS = 10 * 4 + 3;
const CARD_SMALL_JOKER = 52;
const CARD_BIG_JOKER = 53;

function renderCard(card: number): string {
  return renderToStaticMarkup(createElement(PlayingCard, { card }));
}

function countPips(html: string): number {
  return (html.match(/class="card-pip(?:\s|")/g) ?? []).length;
}

describe("标准牌面点数布局", () => {
  it("数字牌有对应数量的花色点数，10 是上五下五", () => {
    expect(pipCountForRank(0)).toBe(3); // 3
    expect(pipCountForRank(7)).toBe(10);
    expect(pipCountForRank(11)).toBe(1); // A
    expect(pipCountForRank(12)).toBe(2); // 2
    expect(pipCountForRank(8)).toBeNull(); // J

    const ten = PIP_LAYOUTS[10]!;
    expect(ten).toHaveLength(10);
    expect(ten.filter((pip) => pip.y > 0)).toHaveLength(5);
    expect(ten.filter((pip) => pip.y < 0)).toHaveLength(5);
    expect(pipPositionsForRank(7)).toHaveLength(10);
  });

  it("J/Q/K 是人物牌，王是特殊牌", () => {
    expect(cardFaceKind(8)).toBe("court");
    expect(cardFaceKind(9)).toBe("court");
    expect(cardFaceKind(10)).toBe("court");
    expect(cardFaceKind(11)).toBe("ace");
    expect(cardFaceKind(13)).toBe("joker");
    expect(cardFaceKind(14)).toBe("joker");
  });
});

describe("新版牌面渲染", () => {
  it("红桃 10 画出 10 颗红桃点数", () => {
    const html = renderCard(CARD_10_HEARTS);
    expect(countPips(html)).toBe(10);
    expect(html).toContain("♥");
    expect(html).toContain("card-corner--bottom");
  });

  it("A 是一颗大点数，并保留双角标", () => {
    const html = renderCard(CARD_A_SPADES);
    expect(countPips(html)).toBe(1);
    expect(html).toContain("card-pip--ace");
    expect(html).toContain("card-corner--bottom");
  });

  it("J/Q/K 分别绘制王子、皇后、国王", () => {
    expect(renderCard(CARD_J_HEARTS)).toContain("court-art--prince");
    expect(renderCard(CARD_Q_SPADES)).toContain("court-art--queen");
    expect(renderCard(CARD_K_DIAMONDS)).toContain("court-art--king");
    for (const card of [CARD_J_HEARTS, CARD_Q_SPADES, CARD_K_DIAMONDS]) {
      const html = renderCard(card);
      expect(countPips(html)).toBe(0);
    }
  });

  it("大小王使用不同颜色的王冠图案", () => {
    const small = renderCard(CARD_SMALL_JOKER);
    const big = renderCard(CARD_BIG_JOKER);
    expect(small).toContain("joker-art--small");
    expect(big).toContain("joker-art--big");
    expect(small).toContain("joker-crown");
    expect(big).toContain("joker-crown");
    expect(small).not.toBe(big);
  });
});
