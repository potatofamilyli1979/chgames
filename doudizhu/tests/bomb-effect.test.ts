import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SpecialEffect } from "../src/ui/SpecialEffect";

describe("炸弹特效集成", () => {
  it("炸弹使用 DouDizhuBombEffect，并显示炸弹字标", () => {
    const html = renderToStaticMarkup(
      createElement(SpecialEffect, {
        effect: { kind: "bomb", label: "炸弹", id: "test-bomb" },
      }),
    );
    expect(html).toContain("ddz-bomb-overlay");
    expect(html).toContain("炸弹!");
    expect(html).not.toContain("fx-overlay--bomb");
  });

  it("王炸使用新的 RocketEffect，而不是普通炸弹或旧火箭", () => {
    const html = renderToStaticMarkup(
      createElement(SpecialEffect, {
        effect: { kind: "rocket", label: "王炸", id: "test-rocket" },
      }),
    );
    expect(html).toContain("ddz-rocket-overlay");
    expect(html).toContain("王炸!");
    expect(html).not.toContain("ddz-bomb-overlay");
    expect(html).not.toContain("fx-overlay--rocket");
  });
});
