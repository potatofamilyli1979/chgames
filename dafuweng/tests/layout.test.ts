import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CHARACTER_IDS } from "../src/characters";
import { SPRITE_DIRECTIONS } from "../src/ui/sprites";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

function readParent(file: string): string {
  return readFileSync(resolve(process.cwd(), "..", file), "utf8");
}

describe("移动端、桌面端与大厅集成静态回归", () => {
  const css = read("src/styles.css");
  const html = read("index.html");
  const app = read("src/App.tsx");
  const game = read("src/core/game.ts");
  const board = read("src/core/board.ts");
  const ai = read("src/ai/ai.ts");
  const sprites = read("src/ui/sprites.ts");
  const persistence = read("src/persistence.ts");
  const map = read("src/core/map.ts");
  const events = read("src/core/events.ts");
  const gods = read("src/core/gods.ts");
  const isoBoard = read("src/ui/IsoBoard.tsx");
  const isoRenderer = read("src/ui/isoRenderer.ts");
  const packageJson = JSON.parse(read("package.json")) as {
    scripts: Record<string, string>;
    dependencies: Record<string, string>;
  };
  const vite = read("vite.config.ts");
  const tauri = read("src-tauri/tauri.conf.json");
  const lobby = readParent("game_lobby/index.html");
  const rootReadme = readParent("README.md");
  const lobbyReadme = readParent("game_lobby/README.txt");
  const e2e = read("scripts/e2e-cdp.mjs");

  it("声明安全区、动态视口、主题色与小屏适配", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="color-scheme"');
    expect(html).toContain("大富翁");
    expect(css).toContain("--dvh: 100vh");
    expect(css).toContain("--dvh: 100dvh");
    expect(css).toContain("env(safe-area-inset-top");
    expect(css).toContain("env(safe-area-inset-bottom");
    expect(css).toContain("env(safe-area-inset-left");
    expect(css).toContain("env(safe-area-inset-right");
    expect(css).toContain("height: var(--dvh)");
    expect(css).not.toContain("min-height: 700px");
  });

  it("覆盖手机竖屏、平板竖屏、横屏矮屏与桌面布局", () => {
    expect(css).toContain(
      "@media (max-width: 699px), (min-width: 700px) and (max-width: 1099px) and (orientation: portrait)",
    );
    expect(css).toContain("@media (min-width: 700px) and (max-width: 1099px)");
    expect(css).toContain(
      "@media (orientation: landscape) and (max-height: 560px) and (max-width: 1000px)",
    );
    expect(css).toContain("@media (max-width: 380px) and (orientation: portrait)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".dw-board.dw-iso");
    expect(css).toContain("aspect-ratio: 4 / 3");
    expect(css).toContain("aspect-ratio: 1.1 / 1");
    expect(css).toContain("touch-action: none");
    expect(css).toContain("@media (min-width: 700px) and (max-width: 1099px) and (orientation: portrait)");
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("position: sticky");
    expect(css).toContain(".dw-die");
    expect(css).toContain(".dw-actions__who");
    expect(css).toContain(".dw-citypanel__compact");
  });

  it("选择页与操作按钮在 100dvh 内固定底栏，触控按钮至少 44px", () => {
    expect(css).toMatch(/\.dw-pick \{[\s\S]*?height: var\(--dvh\);/);
    expect(css).toMatch(/\.dw-pick__main \{[\s\S]*?overflow-y: auto;/);
    expect(css).toContain(".dw-btn {\n  min-height: 44px;");
    expect(css).toContain("width: min(100%, calc((var(--dvh) - 60px) * 1.3333))");
    expect(css).toContain(".dw-citypanel__compact-copy h2");
    expect(css).toMatch(/\.dw-actions__controls \.dw-btn \{[\s\S]*?min-height: 42px;/);
  });

  it("每局只加载上场 4 人的 8 方向，不在运行时镜像角色", () => {
    expect(sprites).toContain("state.players");
    expect(sprites).toContain("SPRITE_DIRECTIONS");
    expect(sprites).toContain("preloadActiveSprites");
    expect(sprites).not.toContain("CHARACTER_IDS");
    expect(sprites).not.toContain("scaleX");
    expect(css).not.toContain("scaleX(-1)");
  });

  it("角色每走一格 500ms（每秒 2 格），行走按帧插值，跟随镜头同步移动", () => {
    expect(app).toMatch(/const STEP_DELAY_MS = 500;/);
    expect(app).toContain("startedAt: performance.now()");
    expect(isoBoard).toContain("requestAnimationFrame");
    expect(isoBoard).toContain("motionProgress");
    expect(isoRenderer).toContain("tokenProgress");
  });

  it("长安 48 格地图是固定不规则设计：有转折、有 8 处 2×2 名胜大盘", () => {
    expect(map).toContain("MAP_CELLS");
    expect(map).toContain("MAJOR_ZONES");
    expect(map).toContain("长安城的固定 48 格道路");
    expect(map).toContain("SITE_CELLS");
    expect(isoRenderer).toContain("drawRoad");
    expect(isoRenderer).toContain("drawSiteGround");
    expect(isoRenderer).toContain("siteWorld");
    expect(map).toContain("2×2");
    expect(map).toContain("14×10 外廓");
    expect((map.match(/^\s+\d+: \[/gm) ?? []).length).toBe(8);
    expect(isoBoard).toContain("activeFocusPoint");
    expect(isoBoard).toContain('data-action="fit"');
    expect(isoBoard).toContain('data-action="follow"');
    expect(isoBoard).toContain("onPointerMove");
    expect(isoBoard).toContain("drawIsoScene");
    expect(isoRenderer).toContain("tileAtScreen");
    expect(isoRenderer).toContain("ISO_FIT_BOUNDS");
    expect(isoRenderer).toContain("drawZone");
    expect(isoRenderer).toContain("drawBuilding");
    expect(isoRenderer).not.toContain("Three");
  });

  it("规则、AI 与界面分离，规则内不依赖 React 或浏览器计时器", () => {
    expect(game).not.toContain("react");
    expect(game).not.toContain("window.");
    expect(game).not.toContain("setTimeout");
    expect(ai).not.toContain("react");
    expect(board).not.toContain("react");
    expect(board).not.toContain("Math.random");
    expect(game).toContain("rollDice");
    expect(game).toContain("buyProperty");
    expect(game).toContain("upgradeProperty");
    expect(game).toContain("dismissCard");
    expect(game).toContain("endTurn");
    expect(ai).toContain("aiStep");
    expect(app).toContain("aiStep");
    expect(app).toContain("useLayoutEffect");
    expect(persistence).toContain("dafuweng:saved-game:v2");
    expect(events).toContain("EVENT_CARDS");
    expect(events).toContain("god");
    expect(events).toContain("disaster");
    expect(gods).toContain("caishen");
    expect(gods).toContain("shuaishen");
    expect(gods).toContain("lucky");
    expect(game).toContain("tickGods");
    expect(game).toContain("caishen");
    expect(game).toContain("shuaishen");
    expect(game).toContain("幸运星");
  });

  it("网页构建、开发端口、桌面标识与窗口最小尺寸符合约定", () => {
    expect(packageJson.scripts["build:web"]).toBe("tsc && vite build --base=/dafuweng/");
    expect(packageJson.scripts.build).toBe("tsc && vite build");
    expect(packageJson.dependencies).not.toHaveProperty("three");
    expect(packageJson.dependencies.react).toMatch(/^\^?19/);
    expect(vite).toContain("port: 1450");
    expect(vite).toContain("1450");
    expect(vite).not.toContain("port: 1440");
    expect(tauri).toContain('"productName": "dafuweng"');
    expect(tauri).toContain('"identifier": "com.david.dafuweng"');
    expect(tauri).toContain('"devUrl": "http://localhost:1450"');
    expect(tauri).toContain('"minWidth": 1024');
    expect(tauri).toContain('"minHeight": 720');
    expect(tauri).toContain('"beforeBuildCommand": "pnpm build"');
    expect(tauri).toContain('"frontendDist": "../dist"');
    expect(tauri).not.toContain("build:web");
  });

  it("大厅已正式接入大富翁，围棋五子棋仍为占位，文档同步", () => {
    expect(lobby).toContain('<a class="game-card" href="dafuweng/">');
    const cardStart = lobby.indexOf('<a class="game-card" href="dafuweng/">');
    const card = lobby.slice(cardStart, lobby.indexOf("</a>", cardStart) + 4);
    expect(card).toContain("大富翁");
    expect(card).toContain("开始游戏");
    expect(card).not.toContain("is-coming");
    expect((lobby.match(/<div class="game-card is-coming"/g) ?? []).length).toBe(2);
    expect(lobby).toContain("大富翁已开放");
    expect(lobbyReadme).toContain("dafuweng/");
    expect(lobbyReadme).toContain("大富翁");
    expect(rootReadme).toContain("dafuweng");
    expect(rootReadme).toContain("大富翁");
    expect(rootReadme).not.toContain("大富翁 — 尚未开始");
  });

  it("没有外部网络依赖，没有 3D 运行时", () => {
    for (const file of [
      "index.html",
      "src/App.tsx",
      "src/styles.css",
      "src/ui/CityScene.tsx",
      "src/ui/sprites.ts",
      "src/ui/IsoBoard.tsx",
      "src/ui/isoRenderer.ts",
      "src/core/map.ts",
      "src/core/events.ts",
      "src/audio/audio.ts",
    ]) {
      expect(read(file)).not.toContain("https://");
      expect(read(file)).not.toContain("http://");
    }
    expect(sprites).not.toContain("three");
    expect(css).not.toContain("three");
    expect(packageJson.dependencies).not.toHaveProperty("three");
  });

  it("浏览器冒烟脚本覆盖九种视口、真实点击与事件/收租/结束流程", () => {
    for (const size of ["1280, 800", "1024, 768", "768, 1024", "390, 844", "360, 640", "320, 568", "568, 320", "667, 375", "844, 390"]) {
      expect(e2e).toContain(`[${size}]`);
    }
    expect(e2e).toContain("Input.dispatchMouseEvent");
    expect(e2e).toContain('data-action="roll-dice"');
    expect(e2e).toContain('data-action="buy"');
    expect(e2e).toContain("过路费");
    expect(e2e).toContain("card-dialog");
    expect(e2e).toContain('data-action="end-turn"');
    expect(e2e).toContain("result-modal");
    expect(e2e).toContain("console error");
    expect(e2e).toContain("无 404");
  });

  it("资源目录包含图标、音频、6 位可用角色的头像/精灵/开场白与 8 张建筑表", () => {
    expect(statSync(resolve(process.cwd(), "public/audio/bgm.mp3")).size).toBeGreaterThan(300000);
    for (const name of ["dice", "buy", "rent", "card", "win"]) {
      expect(statSync(resolve(process.cwd(), `public/audio/${name}.wav`)).size).toBeGreaterThan(20000);
    }
    expect(statSync(resolve(process.cwd(), "public/favicon.png")).size).toBeGreaterThan(1000);
    for (const id of CHARACTER_IDS) {
      expect(
        statSync(resolve(process.cwd(), `public/avatars/characters/${id}.webp`)).size,
      ).toBeGreaterThan(1000);
      expect(
        statSync(resolve(process.cwd(), `public/voice/intro/${id}.wav`)).size,
      ).toBeGreaterThan(20000);
      for (const direction of SPRITE_DIRECTIONS) {
        expect(
          statSync(resolve(process.cwd(), `public/sprites/${id}-${direction}.webp`)).size,
        ).toBeGreaterThan(3000);
      }
    }
    expect(readdirSync(resolve(process.cwd(), "public/buildings"))).toHaveLength(8);
    for (const file of readdirSync(resolve(process.cwd(), "public/buildings"))) {
      expect(file.endsWith(".webp")).toBe(true);
      const buffer = readFileSync(resolve(process.cwd(), "public/buildings", file));
      // 5 类 × 4 级 = 20 帧，单帧 192×224。
      expect(buffer.readUIntLE(24, 3) + 1).toBe(192 * 20);
      expect(buffer.readUIntLE(27, 3) + 1).toBe(224);
    }
    expect(readdirSync(resolve(process.cwd(), "public/sprites")).every((file) => file.endsWith(".webp"))).toBe(true);
  });
});
