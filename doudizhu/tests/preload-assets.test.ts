import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ASSET_GROUPS, ASSET_TOTAL } from "../src/preloadAssets";
import { LoadingScreen } from "../src/ui/LoadingScreen";

function fileForUrl(url: string): string {
  return resolve(process.cwd(), "public", url.replace(/^\/+/, "").split("?")[0]!);
}

describe("启动资源预加载", () => {
  it("预加载应用图标、54 张 WebP 牌面、4 张界面图片和 15 张角色头像", () => {
    expect(ASSET_GROUPS.map((group) => [group.id, group.urls.length])).toEqual([
      ["brand", 1],
      ["cards", 54],
      ["interface", 4],
      ["characters", 15],
    ]);
    expect(ASSET_TOTAL).toBe(74);
    for (const group of ASSET_GROUPS) {
      for (const url of group.urls) {
        expect(existsSync(fileForUrl(url)), `缺少 ${url}`).toBe(true);
        if (group.id === "cards" || group.id === "characters") {
          const bytes = readFileSync(fileForUrl(url));
          expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
        }
      }
    }
  });

  it("预加载列表不重复，头像和图标都在列表里", () => {
    const urls = ASSET_GROUPS.flatMap((group) => group.urls);
    expect(new Set(urls).size).toBe(ASSET_TOTAL);
    expect(urls).toContain("/avatars/landlord.png");
    expect(urls).toContain("/avatars/farmer.png");
    expect(urls).toContain("/app-icon.png");
  });
});

describe("启动加载界面", () => {
  it("显示进度条、当前资源和百分比", () => {
    const html = renderToStaticMarkup(
      createElement(LoadingScreen, {
        progress: { done: 30, total: 59, group: "牌面" },
        error: null,
        onRetry: () => {},
      }),
    );
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="51"');
    expect(html).toContain("正在加载牌面");
    expect(html).toContain("51%");
  });

  it("加载失败时显示错误和重试按钮", () => {
    const html = renderToStaticMarkup(
      createElement(LoadingScreen, {
        progress: { done: 30, total: 59, group: "牌面" },
        error: "图片加载失败",
        onRetry: () => {},
      }),
    );
    expect(html).toContain("图片加载失败");
    expect(html).toContain("重新加载");
    expect(html).not.toContain('role="progressbar"');
  });
});
