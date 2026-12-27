import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SpecialEffect } from "../src/ui/SpecialEffect";
import { WinFireworksEffect } from "../src/ui/WinFireworksEffect";

describe("即梦新特效接入", () => {
  it("顺子、连对、飞机、三带、四带分别渲染对应组件和字标", () => {
    const cases = [
      { kind: "straight", label: "顺子", root: "ddz-straight-overlay" },
      { kind: "chain", label: "连对", root: "ddz-pairs-overlay" },
      { kind: "plane", label: "飞机", root: "ddz-plane-overlay" },
      { kind: "triple", label: "三带", root: "ddz-triple-overlay" },
      { kind: "four", label: "四带", root: "ddz-four-overlay" },
    ] as const;
    for (const effect of cases) {
      const html = renderToStaticMarkup(
        createElement(SpecialEffect, {
          effect: { kind: effect.kind, label: "旧标签", id: `test-${effect.kind}` },
        }),
      );
      expect(html).toContain(effect.root);
      expect(html).toContain(effect.label);
      expect(html).not.toContain("fx-overlay");
    }
  });

  it("赢牌烟花使用 5 波礼花和 22 枚飘带/星光", () => {
    const html = renderToStaticMarkup(
      createElement(WinFireworksEffect, {
        active: true,
        playKey: "win-test",
        scale: 0.9,
        zIndex: 40,
      }),
    );
    expect(html).toContain("ddz-fw-overlay");
    expect((html.match(/ddz-fw-shell/g) ?? []).length).toBe(5);
    expect((html.match(/ddz-fw-confetti/g) ?? []).length).toBe(22);
  });

  it("赢牌烟花固定在视口内裁切，并在手机上缩小，避免撑开移动端页面", () => {
    const css = readFileSync(
      resolve(process.cwd(), "src/ui/WinFireworksEffect.css"),
      "utf8",
    );
    expect(css).toContain("position: fixed;");
    expect(css).toContain("overflow: hidden;");
    expect(css).toContain("scale(calc(var(--ddz-scale) * 0.62))");
    expect(css).toContain("scale(calc(var(--ddz-scale) * 0.78))");
  });
});
