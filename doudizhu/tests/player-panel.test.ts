import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayerPanel } from "../src/ui/PlayerPanel";

function renderPanel(role: "landlord" | "farmer" | null): string {
  return renderToStaticMarkup(
    createElement(PlayerPanel, {
      name: "宋江",
      side: "left",
      role,
      balance: 200,
      wins: 0,
      losses: 0,
      cardCount: 3,
      isCurrent: false,
      bidding: false,
      bid: null,
      passed: false,
      phase: "playing",
    }),
  );
}

describe("对手牌背", () => {
  it("地主使用红色牌背，农民使用蓝色牌背", () => {
    expect(renderPanel("landlord")).toContain("card--back card--xs red");
    expect(renderPanel("farmer")).toContain("card--back card--xs");
    expect(renderPanel("farmer")).not.toContain(" card--xs red");
    expect(renderPanel(null)).not.toContain("card--xs red");
  });

  it("对手卡片使用角色大头像，而不是地主/农民小头像", () => {
    const html = renderPanel("landlord");
    expect(html).toContain("avatars/characters/songjiang.webp");
    expect(html).toContain("avatar--lg");
    expect(html).toContain("avatar--character");
    expect(html).not.toContain("avatars/landlord.png");
  });
});
