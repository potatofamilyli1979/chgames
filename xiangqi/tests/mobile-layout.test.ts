import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("移动端与桌面端布局静态回归", () => {
  const css = read("src/styles.css");
  const html = read("index.html");
  const app = read("src/App.tsx");
  const runtime = read("src/runtime.ts");
  const board = read("src/ui/Board.tsx");
  const vite = read("vite.config.ts");
  const tauri = read("src-tauri/tauri.conf.json");
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };

  it("声明安全区、动态视口和主题色", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="color-scheme"');
    expect(css).toContain("env(safe-area-inset-top");
    expect(css).toContain("env(safe-area-inset-bottom");
    expect(css).toContain("env(safe-area-inset-left");
    expect(css).toContain("env(safe-area-inset-right");
    expect(css).toContain("--dvh: 100vh");
    expect(css).toContain("--dvh: 100dvh");
  });

  it("包含竖屏、横屏、平板的布局断点", () => {
    expect(css).toContain("@media (min-width: 900px)");
    expect(css).toContain("@media (max-width: 600px)");
    expect(css).toContain(
      "@media (orientation: landscape) and (max-height: 560px) and (max-width: 1000px)",
    );
    // 横屏利用高度、隐藏棋谱和帮助文字，但不影响必要按钮。
    expect(css).toContain("calc((var(--dvh) - 54px) * 0.9)");
    expect(css).toContain(".xq-moves,\n  .xq-help {\n    display: none;");
    expect(css).not.toContain("min-height: 700px");
  });

  it("棋盘使用 SVG 等比缩放，不写死大像素尺寸", () => {
    expect(board).toContain("viewBox");
    expect(css).toContain("aspect-ratio: 9 / 10");
    expect(css).toContain(".xq-board {\n  display: block;\n  width: 100%;");
  });

  it("支持点击与拖动走棋，并避免与滚动冲突", () => {
    expect(board).toContain("onPointerDown={handlePointerDown}");
    expect(board).toContain("onPointerMove={handlePointerMove}");
    expect(board).toContain("onPointerUp={handlePointerUp}");
    expect(board).toContain("onPointerCancel={handlePointerCancel}");
    expect(board).toContain("setPointerCapture");
    expect(css).toContain("touch-action: none");
    expect(app).toContain("legalMoves");
    expect(board).toContain("targetMarkers");
    expect(board).toContain("hint");
  });

  it("提供新局、悔棋、提示和难度选择", () => {
    expect(app).toContain("新局");
    expect(app).toContain("悔棋");
    expect(app).toContain("提示中");
    expect(app).toContain("aria-label=\"电脑难度\"");
    expect(app).toContain("DIFFICULTY_OPTIONS");
    expect(app).toContain("aria-label=\"对局模式\"");
    expect(app).toContain("aria-pressed");
    expect(css).toContain(".xq-action");
    expect(css).toContain("min-height: 42px");
    expect(css).toContain("min-height: 38px");
  });

  it("触屏可用，不依赖 hover；不使用全屏毛玻璃和无限动画", () => {
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("@keyframes");
    expect(css).not.toContain("animation:");
    expect(css).not.toContain("infinite");
    expect(app).not.toContain("onMouseEnter");
    expect(app).not.toContain("onMouseOver");
  });

  it("网页从大厅返回使用相对路径，桌面端不显示大厅入口", () => {
    expect(app).toContain("isTauriRuntime");
    expect(app).toContain('from "./runtime"');
    expect(app).toContain('href="../"');
    expect(runtime).toContain("__TAURI_INTERNALS__");
    expect(runtime).toContain('window.location.protocol === "tauri:"');
    expect(app).toContain("返回棋牌大厅");
  });

  it("Tauri 使用独立的象棋标识、端口和窗口尺寸", () => {
    expect(tauri).toContain('"productName": "xiangqi"');
    expect(tauri).toContain('"identifier": "com.david.xiangqi"');
    expect(tauri).toContain('"devUrl": "http://localhost:1430"');
    expect(tauri).toContain('"title": "中国象棋 · 单机版"');
    expect(tauri).toContain('"minWidth": 900');
    expect(tauri).toContain('"minHeight": 720');
    expect(vite).toContain("port: 1430");
    expect(vite).toContain("port: 1431");
  });

  it("网页构建使用 /xiangqi/ 子路径", () => {
    expect(pkg.scripts["build:web"]).toContain("vite build --base=/xiangqi/");
    expect(pkg.scripts.build).not.toContain("--base=/xiangqi/");
  });

  it("包含继续对局提示和背景音乐/音效开关", () => {
    expect(app).toContain("发现未完成的对局");
    expect(app).toContain("继续上一局");
    expect(app).toContain("新开一局");
    expect(app).toContain('data-action="resume"');
    expect(app).toContain('data-action="new"');
    expect(app).toContain('data-audio="music"');
    expect(app).toContain('data-audio="sfx"');
    expect(app).toContain('aria-label="背景音乐"');
    expect(app).toContain('aria-label="落子音效"');
    expect(app).toContain("loadSavedGame");
    expect(app).toContain("saveGame");
    expect(css).toContain(".xq-resume-backdrop");
    expect(css).toContain(".xq-audio-toggle");
    expect(app).toContain('aria-modal="true"');
  });
});
