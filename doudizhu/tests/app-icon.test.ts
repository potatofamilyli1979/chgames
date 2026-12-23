import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandMark } from "../src/ui/BrandMark";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("应用图标", () => {
  it("网页使用新的 PNG 图标", () => {
    for (const name of ["favicon.png", "apple-touch-icon.png", "app-icon.png"]) {
      const file = resolve(process.cwd(), "public", name);
      expect(existsSync(file), `缺少 public/${name}`).toBe(true);
      expect(readFileSync(file).subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    }
    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).toContain('href="/favicon.png"');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).not.toContain("favicon.svg");
  });

  it("顶栏徽章使用新的应用图标", () => {
    const html = renderToStaticMarkup(createElement(BrandMark));
    expect(html).toContain('class="brand-mark"');
    expect(html).toContain("app-icon.png");
    expect(html).not.toContain(">斗<");
  });

  it("Tauri 桌面图标齐全", () => {
    for (const name of [
      "32x32.png",
      "128x128.png",
      "128x128@2x.png",
      "icon.png",
      "icon.ico",
      "icon.icns",
    ]) {
      expect(existsSync(resolve(process.cwd(), "src-tauri/icons", name)), `缺少 ${name}`).toBe(
        true,
      );
    }
  });
});
