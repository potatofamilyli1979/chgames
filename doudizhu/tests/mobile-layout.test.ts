import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("移动浏览器适配", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");

  it("允许内容延伸到安全区并声明主题色", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="color-scheme"');
  });

  it("包含竖屏、小屏、横屏、平板断点和动态视口规则", () => {
    expect(css).toContain("@media (max-width: 760px)");
    expect(css).toContain("@media (max-width: 359px)");
    expect(css).toContain("@media (min-width: 761px) and (max-width: 1000px)");
    expect(css).toContain(
      "@media (orientation: landscape) and (max-height: 560px) and (max-width: 1000px)",
    );
    expect(css).toContain("height: 100dvh");
    expect(css).toContain("env(safe-area-inset-bottom)");
  });

  it("支持 20 张地主手牌和触屏长按候选", () => {
    expect(css).toContain(".hand--large .card + .card");
    expect(app).toContain("function prefersTouchControls");
    expect(app).toContain("function handleCardPointerDown");
    expect(app).toContain("长按牌面查看候选");
    expect(app).toContain("hand--large");
    expect(app).toContain("--hand-count");
    expect(css).toContain("played-cards--medium");
    expect(css).toContain("played-cards--many");
    expect(app).toContain("onPointerDown={handleCardPointerDown}");
    expect(app).toContain("TWO_ROW_HAND_QUERY");
    expect(app).toContain('const TWO_ROW_HAND_QUERY = "(max-width: 760px) and (orientation: portrait)"');
    expect(app).not.toContain("min-height: 700px");
    expect(css).toContain(".bottom-card-row .card");
    expect(css).toContain("min-height: min-content");
    expect(app).toContain("hand--two-row");
    expect(app).toContain("hand-row");
    expect(app).toContain("control-buttons");
    expect(app).toContain("human-info--landscape");
    expect(css).toContain("--card-scale: 1.17");
    expect(css).toContain(".human-info--landscape");
    expect(css).toContain(".control-buttons");
    expect(css).toContain('"avatar body"');
    expect(css).toContain("--avatar-size: 72px");
    expect(css).toContain("--avatar-size: 80px");
    expect(css).toContain("--avatar-size: 70px");
  });
});
