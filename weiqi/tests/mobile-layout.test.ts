import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("围棋移动端/桌面端布局与交互静态回归", () => {
  const css = read("src/styles.css");
  const html = read("index.html");
  const app = read("src/App.tsx");
  const board = read("src/ui/Board.tsx");
  const audio = read("src/audio/audio.ts");
  const runtime = read("src/runtime.ts");
  const client = read("src/ai/gnugoClient.ts");
  const vite = read("vite.config.ts");
  const tauri = read("src-tauri/tauri.conf.json");
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };

  it("动态视口、安全区、主题色与 viewport-fit=cover", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="color-scheme"');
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

  it("棋盘用 SVG 等比缩放，命中最近交叉点并留出容差", () => {
    expect(board).toContain("viewBox");
    expect(board).toContain("vertexForPoint");
    expect(board).toContain("Math.round");
    expect(board).toContain("HIT_TOLERANCE");
    expect(board).toContain("onClick={handleClick}");
    expect(board).toContain("onPointerMove={handlePointerMove}");
    expect(board).toContain("role=\"group\"");
    expect(css).toContain(".weiqi-board {");
    expect(css).toContain("width: 100%");
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain("user-select: none");
  });

  it("对局状态栏高度固定，思考/加载提示不会推动棋盘", () => {
    const statusCss = /\.weiqi-stage-status \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(statusCss).toContain("position: relative");
    expect(statusCss).toContain("height: 34px");
    expect(statusCss).toContain("min-height: 34px");
    const textCss = /\.weiqi-stage-text \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(textCss).toContain("white-space: nowrap");
    expect(textCss).toContain("text-overflow: ellipsis");
    const progressCss = /\.weiqi-stage-progress \{[\s\S]*?\}/.exec(css)?.[0] ?? "";
    expect(progressCss).toContain("position: absolute");
    expect(progressCss).not.toContain("width: 100%");
    // 进度条必须在状态栏内部，脱离文档流，不参与 stage 的 flex 布局。
    const statusStart = app.indexOf('className="weiqi-stage-status"');
    const progressStart = app.indexOf('className="weiqi-stage-progress"');
    const boardStart = app.indexOf('className="weiqi-board-wrap"');
    expect(statusStart).toBeGreaterThan(-1);
    expect(progressStart).toBeGreaterThan(statusStart);
    expect(progressStart).toBeLessThan(boardStart);
  });

  it("棋盘状态：坐标、星位、上一手、提子动画、死子与地域标记", () => {
    expect(board).toContain("GTP_LETTERS");
    expect(board).toContain("starPoints");
    expect(board).toContain("weiqi-stone--last");
    expect(board).toContain("weiqi-captured-stone");
    expect(board).toContain("weiqi-stone--dead");
    expect(board).toContain("weiqi-territory");
    expect(board).toContain("lastMove === vertex");
    expect(css).toContain("@keyframes weiqi-capture-fade");
    expect(css).toContain(".weiqi-stone--dead");
    expect(css).toContain(".weiqi-territory");
  });

  it("顶栏/对局区控件齐全，触摸目标足够大，不依赖 hover", () => {
    for (const text of [
      "新局",
      "设置",
      "悔棋",
      "停一手",
      "认输",
      "确认数目",
      "继续对局",
      "取消思考",
      "让电脑继续",
    ]) {
      expect(app).toContain(text);
    }
    for (const label of ["棋盘大小", "电脑难度", "对局模式", "背景音乐", "落子音效"]) {
      expect(app).toContain(`aria-label="${label}"`);
    }
    expect(app).toContain('data-audio="music"');
    expect(app).toContain('data-audio="sfx"');
    expect(app).toContain('data-action="cancel-ai"');
    expect(app).toContain('data-action="confirm-score"');
    expect(app).toContain('data-confirm="yes"');
    expect(css).toContain("min-height: 44px");
    expect(app).not.toContain("onMouseEnter");
    expect(app).not.toContain("onMouseOver");
    expect(board).not.toContain("onMouseEnter");
    expect(board).not.toContain("onMouseOver");
  });

  it("古风视觉：宣纸面板、朱砂印、木纹棋盘、本地衬线字体与水墨背景", () => {
    expect(app).toContain("InkBackdrop");
    expect(app).toContain("weiqi-seal");
    expect(app).toContain("松间弈");
    expect(css).toContain("--serif");
    expect(css).toContain("Kaiti SC");
    expect(css).toContain("Noto Serif CJK SC");
    expect(css).toContain("radial-gradient");
    expect(board).toContain("url(#weiqi-wood)");
    expect(board).toContain("url(#weiqi-black-stone)");
    expect(app).not.toContain("fonts.googleapis.com");
    expect(css).not.toMatch(/https?:\/\/fonts/i);
  });

  it("三档难度、9/13/19 路、人机/双人模式与本地双人", () => {
    expect(app).toContain("BOARD_SIZES.map");
    expect(app).toContain("DIFFICULTY_OPTIONS.map");
    expect(app).toContain('data-mode="local"');
    expect(app).toContain('data-mode="ai"');
    expect(app).toContain("findFallbackMove");
    expect(app).toContain("KataGoClient");
    expect(app).toContain("parseKataGoAction");
    expect(app).toContain("kataGoFallback");
    expect(client).toContain("new Worker");
    expect(client).toContain("type: \"module\"");
  });

  it("结果/确认/设置弹窗为模态对话框；有取消、继续与重开路径", () => {
    expect(app).toContain('role="dialog"');
    expect(app).toContain('aria-modal="true"');
    expect(app).toContain("weiqi-result");
    expect(app).toContain("weiqi-confirm");
    expect(app).toContain("weiqi-settings");
    expect(app).toContain('data-action="view-board"');
    expect(app).toContain('data-action="rematch"');
    expect(app).toContain('data-action="resume-scoring"');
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

  it("Tauri 使用独立产品名、标识、端口、窗口最小尺寸；网页用 /weiqi/ 子路径", () => {
    expect(tauri).toContain('"productName": "weiqi"');
    expect(tauri).toContain('"identifier": "com.david.weiqi"');
    expect(tauri).toContain('"devUrl": "http://localhost:1460"');
    expect(tauri).toContain('"title": "围棋 · 松间弈"');
    expect(tauri).toContain('"minWidth": 960');
    expect(tauri).toContain('"minHeight": 680');
    expect(vite).toContain("port: 1460");
    expect(vite).toContain("port: 1461");
    expect(pkg.scripts["build:web"]).toContain("vite build --base=/weiqi/");
    expect(pkg.scripts.build).not.toContain("--base=/weiqi/");
  });
});
