import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("Linux 桌面端渲染性能约束", () => {
  const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

  it("不使用会让 WebKitGTK 整屏重绘的无限动画或全屏背景模糊", () => {
    expect(css).not.toMatch(/animation:[^;]*\binfinite\b/);
    expect(css).not.toContain("backdrop-filter:");
  });
});
