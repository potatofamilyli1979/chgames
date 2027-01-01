import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("五子棋移动端/桌面端布局与交互静态回归", () => {
  const css = read("src/styles.css");
  const html = read("index.html");
  const app = read("src/App.tsx");
  const board = read("src/ui/Board.tsx");
  const backdrop = read("src/ui/QingchuangBackdrop.tsx");
  const audio = read("src/audio/audio.ts");
  const runtime = read("src/runtime.ts");
  const client = read("src/ai/rapfiClient.ts");
  const worker = read("public/engine/rapfi/rapfi-worker.js");
  const fallback = read("src/ai/fallback.ts");
  const vite = read("vite.config.ts");
  const tauri = read("src-tauri/tauri.conf.json");
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
  const e2e = read("scripts/e2e-cdp.mjs");

  it("动态视口、安全区、主题色与 viewport-fit=cover", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="color-scheme"');
    expect(html).toContain("五子棋 · 晴窗闲弈");
    expect(css).toContain("--dvh: 100vh");
    expect(css).toContain("--dvh: 100dvh");
    expect(css).toContain("@supports (height: 100dvh)");
    for (const side of ["top", "bottom", "left", "right"]) {
      expect(css).toContain(`env(safe-area-inset-${side}`);
    }
    expect(css).not.toContain("min-height: 700px");
  });

  it("包含竖屏、平板、桌面和矮横屏布局：横屏棋盘占高度、侧栏可滚动", () => {
    expect(css).toContain("@media (min-width: 760px)");
    expect(css).toContain("@media (orientation: landscape) and (max-height: 560px)");
    expect(css).toContain('grid-template-areas: "stage rail"');
    expect(css).toContain("@media (max-width: 420px)");
    expect(css).toContain("overflow: auto");
    expect(css).toContain("aspect-ratio: 1");
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("infinite");
    expect(css).not.toContain("min-height: 700px");
  });

  it("棋盘用 SVG 等比缩放，命中最近交叉点，带手数与胜利连线", () => {
    expect(board).toContain("viewBox");
    expect(board).toContain("vertexForPoint");
    expect(board).toContain("Math.round");
    expect(board).toContain("HIT_TOLERANCE");
    expect(board).toContain("onClick={handleClick}");
    expect(board).toContain("onPointerMove={handlePointerMove}");
    expect(board).toContain('role="group"');
    expect(board).toContain("GOMOKU_LETTERS");
    expect(board).toContain("starPoints");
    expect(board).toContain("wuziqi-stone--last");
    expect(board).toContain("wuziqi-stone--win");
    expect(board).toContain("wuziqi-win-line");
    expect(board).toContain("data-vertex");
    expect(board).toContain("data-color");
    expect(board).toContain("data-move");
    expect(board).toContain("lastMove === vertex");
    expect(board).toContain("winningLine");
    expect(css).toContain(".wuziqi-board {");
    expect(css).toContain("width: 100%");
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain("user-select: none");
    expect(css).toContain("@keyframes wuziqi-stone-in");
  });

  it("对局状态栏高度固定，思考/加载提示不会推动棋盘", () => {
    const statusCss = /\.wuziqi-stage-status \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(statusCss).toContain("position: relative");
    expect(statusCss).toContain("height: 34px");
    expect(statusCss).toContain("min-height: 34px");
    const textCss = /\.wuziqi-stage-text \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(textCss).toContain("white-space: nowrap");
    expect(textCss).toContain("text-overflow: ellipsis");
    const progressCss = /\.wuziqi-stage-progress \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(progressCss).toContain("position: absolute");
    expect(progressCss).not.toContain("width: 100%");
    const statusStart = app.indexOf('className="wuziqi-stage-status"');
    const progressStart = app.indexOf('className="wuziqi-stage-progress"');
    const boardStart = app.indexOf('className="wuziqi-board-wrap"');
    expect(statusStart).toBeGreaterThan(-1);
    expect(progressStart).toBeGreaterThan(statusStart);
    expect(progressStart).toBeLessThan(boardStart);
    // E2E 在落子前、思考中、取消后、恢复应手后测量棋盘 top，差值须 ≤1px。
    expect(e2e).toContain("boardTopBefore");
    expect(e2e).toContain("boardTopThinking");
    expect(e2e).toContain("boardTopCancelled");
    expect(e2e).toContain("boardTopSettled");
    expect(e2e.match(/Math\.abs\([^)]*boardTop[^)]*\) <= 1/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  });

  it("顶栏/对局区控件齐全，触摸目标足够大，不依赖 hover", () => {
    for (const label of [
      "新局",
      "设置",
      "悔棋",
      "认输",
      "取消思考",
      "让电脑继续",
      "取消",
      "再来一局",
    ]) {
      expect(app).toContain(label);
    }
    for (const label of ["电脑难度", "对局模式", "背景音乐", "落子音效"]) {
      expect(app).toContain(`aria-label="${label}"`);
    }
    expect(app).toContain('data-audio="music"');
    expect(app).toContain('data-audio="sfx"');
    expect(app).toContain('data-action="cancel-ai"');
    expect(app).toContain('data-action="cancel-ai-stage"');
    expect(app).toContain('data-action="resume-ai"');
    expect(app).toContain('data-confirm="yes"');
    expect(css).toContain("min-height: 44px");
    expect(app).not.toContain("onMouseEnter");
    expect(app).not.toContain("onMouseOver");
    expect(board).not.toContain("onMouseEnter");
    expect(board).not.toContain("onMouseOver");
  });

  it("古风视觉：宣纸面板、朱砂印、木纹棋盘、本地衬线字体与晴窗背景", () => {
    expect(app).toContain("QingchuangBackdrop");
    expect(backdrop).toContain("wuziqi-backdrop");
    expect(backdrop).toContain("窗");
    expect(app).toContain("wuziqi-seal");
    expect(app).toContain("晴窗闲弈");
    expect(app).toContain("五子连珠");
    expect(css).toContain("--serif");
    expect(css).toContain("Kaiti SC");
    expect(css).toContain("Noto Serif CJK SC");
    expect(css).toContain("radial-gradient");
    expect(board).toContain("url(#wuziqi-wood)");
    expect(board).toContain("url(#wuziqi-black-stone)");
    expect(board).toContain("url(#wuziqi-white-stone)");
    expect(app).not.toContain("fonts.googleapis.com");
    expect(css).not.toMatch(/https?:\/\/fonts/i);
  });

  it("三档难度、人机/双人、Rapfi 与本地简化 AI 降级", () => {
    expect(app).toContain("DIFFICULTY_OPTIONS.map");
    expect(app).toContain('data-mode="local"');
    expect(app).toContain('data-mode="ai"');
    expect(app).toContain("findFallbackMove");
    expect(app).toContain("RapfiClient");
    expect(app).toContain("data-fallback");
    expect(fallback).toContain("findFallbackMove");
    expect(fallback).toContain("本地简化 AI");
    expect(client).toContain("new Worker(this.workerUrl.href)");
    expect(client).toContain("rapfi-worker.js");
    expect(client).not.toContain('type: "module"');
    expect(client).toContain("ensureReady");
    expect(client).toContain("cancel(): void");
    expect(worker).toContain("importScripts");
    expect(worker).toContain("wasmBinary");
    expect(worker).toContain("getPreloadedPackage");
    expect(worker).toContain("onReceiveStdout");
  });

  it("结果/确认/设置弹窗为模态对话框；有取消、继续与重开路径", () => {
    expect(app).toContain('role="dialog"');
    expect(app).toContain('aria-modal="true"');
    expect(app).toContain("wuziqi-result");
    expect(app).toContain("wuziqi-confirm");
    expect(app).toContain("wuziqi-settings");
    expect(app).toContain('data-action="view-board"');
    expect(app).toContain('data-action="rematch"');
    expect(app).toContain('data-confirm="no"');
    expect(app).toContain('data-action="close-settings"');
    expect(app).toContain("查看棋盘");
    expect(app).toContain("再来一局");
  });

  it("网页端返回大厅，桌面端隐藏大厅入口，使用 Tauri 判断", () => {
    expect(app).toContain('href="../"');
    expect(app).toContain("返回棋牌大厅");
    expect(app).toContain("isTauriRuntime");
    expect(app).toContain("!isTauri");
    expect(runtime).toContain("__TAURI_INTERNALS__");
    expect(runtime).toContain('window.location.protocol === "tauri:"');
    expect(audio).toContain("isTauriRuntime");
    expect(audio).toContain("URL.createObjectURL");
  });

  it("Tauri 使用独立产品名、标识、端口、窗口最小尺寸；网页用 /wuziqi/ 子路径", () => {
    expect(tauri).toContain('"productName": "wuziqi"');
    expect(tauri).toContain('"identifier": "com.david.wuziqi"');
    expect(tauri).toContain('"devUrl": "http://localhost:1470"');
    expect(tauri).toContain('"title": "五子棋 · 晴窗闲弈"');
    expect(tauri).toContain('"minWidth": 960');
    expect(tauri).toContain('"minHeight": 680');
    expect(vite).toContain("port: 1470");
    expect(vite).toContain("port: 1471");
    expect(pkg.scripts["build:web"]).toContain("vite build --base=/wuziqi/");
    expect(pkg.scripts.build).not.toContain("--base=/wuziqi/");
  });
});
