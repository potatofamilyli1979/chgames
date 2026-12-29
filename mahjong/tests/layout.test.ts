import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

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
  const modals = read("src/ui/Modals.tsx");
  const seatPanel = read("src/ui/SeatPanel.tsx");
  const playerChip = read("src/ui/PlayerChip.tsx");
  const tableWall = read("src/ui/TableWall.tsx");
  const intro = read("src/ui/TableIntro.tsx");
  const tileArt = read("src/ui/TileArt.tsx");
  const tileFace = read("src/ui/TileFace.tsx");
  const tableMotion = read("src/ui/tableMotion.ts");
  const characters = read("src/characters.ts");
  const effects = read("src/ui/effects.ts");
  const audio = read("src/audio/audio.ts");
  const vite = read("vite.config.ts");
  const tauri = read("src-tauri/tauri.conf.json");
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
  const lobby = readParent("game_lobby/index.html");
  const rootReadme = readParent("README.md");
  const lobbyReadme = readParent("game_lobby/README.txt");
  const voicePlan = read("docs/voice-plan.md");
  const voiceSynthesis = read("docs/voice-synthesis.csv");
  const voiceLines = JSON.parse(read("docs/voice-lines.json")) as Array<{
    id: string;
    text: string;
    source: string;
  }>;

  it("声明安全区、动态视口和主题色", () => {
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('content="#071a3e"');
    expect(html).toContain('name="color-scheme"');
    expect(css).toContain("env(safe-area-inset-top");
    expect(css).toContain("env(safe-area-inset-bottom");
    expect(css).toContain("env(safe-area-inset-left");
    expect(css).toContain("env(safe-area-inset-right");
    expect(css).toContain("--dvh: 100vh");
    expect(css).toContain("--dvh: 100dvh");
    expect(css).not.toContain("min-height: 700px");
  });

  it("覆盖手机竖屏、手机横屏和平板/小桌面断点", () => {
    expect(css).toContain("@media (max-width: 600px)");
    expect(css).toContain("(orientation: landscape) and (max-height: 560px) and (max-width: 1000px)");
    expect(css).toContain("@media (min-width: 769px) and (max-width: 1100px)");
    expect(css).toContain("@media (max-width: 380px)");
    expect(css).toContain("@media (orientation: portrait)");
    expect(css).toContain("@media (orientation: portrait) and (max-height: 720px)");
    expect(css).toContain("@media (orientation: landscape) and (max-height: 560px)");
    expect(css).toContain("@supports (height: 100dvh)");
    // 横屏手牌保持单行；竖屏改由下方的两排大牌面规则覆盖。
    expect(css).toContain("flex-wrap: nowrap");
    expect(css).toContain("width: min(840px, calc(100vw - 420px))");
  });

  it("不依赖 hover，使用触屏点击/拖动，动画均为有限时长且没有全屏毛玻璃", () => {
    expect(app).toContain("HandTileButton");
    expect(app).toContain("onSelect");
    expect(app).toContain("onDiscard");
    expect(app).not.toContain("onMouseEnter");
    expect(app).not.toContain("onMouseOver");
    expect(css).not.toContain("backdrop-filter");
    expect(css).not.toContain("infinite");
    // 掷骰、发牌和动作特效使用有限的关键帧动画；出牌/抓牌/鸣牌由有穷的逐帧队列驱动。
    expect(css).toContain("@keyframes mj-die-roll");
    expect(css).toContain("@keyframes mj-deal-fly");
    expect(css).toContain("@keyframes mj-effect-pop");
    expect(css).toContain("animation: mj-die-roll");
    expect(css).toContain("animation: mj-deal-fly");
    expect(css).toContain("animation: mj-effect-pop");
    expect(css).not.toContain("is-discard-latest");
    expect(css).not.toContain("@keyframes mj-discard-from");
    expect(css).toContain(".mj-motion-layer");
    expect(css).toContain("will-change: transform");
    expect(app).toContain("data-motion-busy");
    expect(app).toContain("captureMotionSources");
    expect(app).toContain("playMotionStep");
    expect(app).toContain("playDiscardToCenter");
    expect(app).toContain("parkedDiscardRef");
    expect(app).toContain("flushSync");
    expect(app).toContain("ACTION_INTERVAL_MS = 1000");
    expect(app).toContain("hasActiveTableVoices");
    expect(app).toContain("isTableVoiceWaitingForGesture");
    expect(app).toContain("humanCanAct");
    expect(app).toContain("nextStepLeadsToHuman");
    expect(app).toContain("!humanCanAct(step.state)");
    expect(app).not.toContain('play("claim")');
    const voiceAt = app.indexOf(
      "mahjongAudio.announceTableVoices(tableVoiceForStep(step.event, step.state));",
    );
    const discardAt = app.indexOf(
      "const discard = playDiscardToCenter(step.event, sources, stepHumanSeat, layer);",
    );
    const stepAt = app.indexOf("playback = playMotionStep(");
    expect(voiceAt).toBeGreaterThan(-1);
    expect(discardAt).toBeGreaterThan(-1);
    expect(stepAt).toBeGreaterThan(-1);
    expect(voiceAt).toBeLessThan(discardAt);
    expect(voiceAt).toBeLessThan(stepAt);
    expect(app).toContain("if (!state || !human || state.result) return false;");
    expect(app).toContain(
      "if (!state || !human || humanSeat === null || intro || !tenpai) return;",
    );
    expect(app).toContain('next.event.kind === "flower"');
    expect(app).toContain("const humanDrawnTile");
    expect(app).toContain("movedToEnd(human.hand, humanDrawnTile)");
    expect(app).toContain("tile === humanDrawnTile");
    expect(app).not.toContain("movedToEnd(human.hand, state?.drawnTile");
    expect(playerChip).toContain("state.current === seat");
    expect(playerChip).toContain('state.phase === "discard"');
    expect(audio).toContain("hasActiveTableVoices");
    expect(tableMotion).toContain("copyVisualStyle");
    expect(tableMotion).toContain("landingPulse");
    expect(css).toContain("touch-action: none");
    expect(css).toContain("aspect-ratio: 3 / 4");
    expect(css).toContain(".mj-btn {\n  min-height: 44px;");
    expect(css).toContain("min-height: 44px;");
  });

  it("人类操作栏提示和按钮使用不透明底色，且不显示技术状态提示", () => {
    expect(css).toContain("操作栏提示与按钮统一使用不透明底色");
    expect(css).toContain("background-color: #8fd3a4");
    expect(css).toContain("background-image: linear-gradient(180deg, #dff8e7, #8fd3a4)");
    expect(css).toContain("background-color: #0a2e20");
    expect(css).toContain("background: #0a2a1b");
    expect(css).toContain(".mj-actions__hint.mj-actions__fan-hint");
    expect(app).not.toContain("动作播放中");
    expect(app).not.toContain("思考中");
    expect(app).not.toContain("也可以不胡");
    expect(app).not.toContain("截和制：过牌后");
    expect(modals).not.toContain("不会请求外部网络");
  });

  it("整体为墨绿主题，牌背为浅绿纯色，电脑立牌白色占四分之三", () => {
    expect(css).toContain("--bg: #061a12");
    expect(css).toContain("--panel: #0f3a26");
    expect(css).toContain("--gold: #9bd9b1");
    expect(css).toContain("--gold-strong: #e6fbee");
    expect(css).toContain("--tile-back: #7fc48c");
    expect(css).toContain("linear-gradient(160deg, #1b5b3e 0%, #11422e 55%, #0a2b1d 100%)");
    expect(css).toContain("background: var(--tile-back)");
    expect(css).not.toContain("repeating-linear-gradient");
    expect(css).toContain("#f1e6d2 74%");
    expect(css).toContain("var(--stand-green-1) 75%");
    expect(css).toContain("var(--stand-green-2) 24%");
    expect(css).toContain("#fffefb 25%");
    expect(css).not.toContain("stand-blue");
  });

  it("竖屏手牌两排放大，操作栏与玩家名牌文字同步放大", () => {
    expect(css).toContain("竖屏大牌面");
    expect(css).toContain("--hand-tile-w: clamp(40px, calc((100vw - 40px) / 7), 58px)");
    expect(css).toContain("--own-action-bottom");
    expect(css).toContain("min-height: 44px;");
    expect(css).toContain("font-size: 14px;");
    expect(css).toContain("--river-human-bottom: calc(var(--own-action-bottom) + 98px)");
    expect(css).toContain("top: calc(40% + 12px)");
    expect(css).toContain("top: calc(40% - 6px)");
    expect(css).toContain("top: 233px");
    expect(css).toContain("top: 215px");
    expect(css).toContain("--river-human-top: calc(40% + 30px)");
    expect(css).toContain("--river-human-top: 251px");
  });

  it("俯视牌桌保留四方向手牌、头像、牌河与左右/上下牌墙", () => {
    expect(app).toContain("SeatPanel");
    expect(app).toContain("PlayerChip");
    expect(app).toContain("TableWall");
    expect(app).toContain("TableIntro");
    expect(app).toContain("useTableMetrics");
    expect(app).not.toContain("PlayerPanel");
    expect(seatPanel).toContain('data-position={position}');
    expect(seatPanel).toContain("RiverRow");
    expect(seatPanel).toContain("mj-standing");
    expect(tileFace).toContain("data-meld-id={meld.id}");
    expect(tileFace).toContain("data-tile={tile}");
    expect(playerChip).toContain("PlayerAvatar");
    expect(playerChip).toContain('data-testid="tenpai"');
    expect(playerChip).toContain("characterId");
    expect(playerChip).toContain('"--side-count"');
    expect(tableWall).toContain("WALL_SIDE_CAPACITY");
    expect(tableWall).toContain("wallStats");
    expect(tableWall).toContain("capacity");
    expect(tableWall).toContain("未抓");
    expect(tableWall).toContain("已抓");
    expect(tableWall).toContain("总");
    expect(css).toContain(".mj-table");
    expect(css).toContain(".mj-zone--top");
    expect(css).toContain(".mj-zone--left");
    expect(css).toContain(".mj-zone--right");
    expect(css).toContain(".mj-player-chip");
    expect(app).toContain("effectPosition ? `mj-effect--${effectPosition}`");
    const rightEffect = css.match(/\.mj-effect--right\s*\{([^}]+)\}/)?.[1] ?? "";
    const leftEffect = css.match(/\.mj-effect--left\s*\{([^}]+)\}/)?.[1] ?? "";
    expect(rightEffect).toContain("right: 14%");
    expect(rightEffect).toContain("left: auto");
    expect(rightEffect).toContain("align-items: flex-end");
    expect(leftEffect).toContain("left: 14%");
    expect(leftEffect).toContain("right: auto");
    expect(leftEffect).toContain("align-items: flex-start");
    expect(css).toContain(".mj-wall-group");
    expect(css).toContain(".mj-center-mark");
    expect(css).toContain(".mj-own");
    expect(css).toContain(".mj-river .mj-tile");
    // 牌河/副露与手牌共用同一牌面宽度。
    expect(css).toContain("--face-w: clamp(");
    // 机器手牌尺寸、牌墙短边与比例，竖屏侧家头像跟随手牌。
    expect(css).toContain("--bot-long");
    expect(css).toContain("--bot-short");
    expect(css).toContain("--side-count");
    expect(css).toContain("width: var(--bot-long)");
    expect(css).toContain("width: var(--bot-short)");
    // 牌墙短边沿用机器手牌尺寸，长边按牌面比例计算，只改比例不改容量。
    expect(css).toContain("--wall-long");
    expect(css).toContain("width: var(--wall-long)");
    expect(css).toContain("height: var(--wall-long)");
    expect(css).toContain("calc(var(--bot-short) * 78 / 54)");
    expect(css).toContain("calc(var(--bot-short) * 34 / 24)");
    expect(css).toContain("calc(var(--bot-short) * 25 / 18)");
    // 三家电脑的牌河必须绝对定位到各自方向，不能堆在普通文档流里。
    expect(css).toMatch(/\.mj-zone--top \.mj-river \{\s*position: absolute;/);
    expect(css).toMatch(
      /\.mj-zone--left \.mj-river,\s*\.mj-zone--right \.mj-river \{\s*position: absolute;/,
    );
    expect(characters).toContain("WATER_MARGIN_NAMES");
    expect(characters).toContain("pickWaterMarginCharacters");
  });

  it("标准牌面使用 SVG 万/筒/条/字牌，开局与动作特效均已接入", () => {
    expect(tileArt).toContain("萬");
    expect(tileArt).toContain("東");
    expect(tileArt).toContain("發");
    expect(tileArt).toContain("Flower");
    expect(tileArt).toContain("Dots");
    expect(tileArt).toContain("Sticks");
    expect(tileArt).toContain("Bird");
    expect(tileArt).toContain("Rosette");
    expect(tileArt).toContain("BambooStick");
    expect(tileArt).toContain("MGlyph");
    expect(tileArt).toContain("Chrysanthemum");
    expect(tileArt).toContain("Lotus");
    expect(tileArt).toContain("data-flower");
    expect(css).toContain(".mj-tile-art");
    expect(css).toContain(".mj-tile-art__text");
    expect(css).toContain(".mj-avatar");
    expect(css).toContain(".mj-avatar__wind");
    expect(css).toContain(".mj-compass");
    expect(css).toContain(".mj-intro");
    expect(css).toContain(".mj-effect");
    expect(css).toContain(".mj-effect--chi");
    expect(css).toContain(".mj-effect--peng");
    expect(css).toContain(".mj-effect--gang");
    expect(css).toContain(".mj-effect--hu");
    expect(css).toContain(".mj-effect--ting");
    expect(css).toContain(".mj-effect--liuju");
    expect(css).toContain("pointer-events: none");
    expect(intro).toContain('data-testid="intro"');
    expect(intro).toContain('data-phase={phase}');
    expect(intro).toContain('data-action="skip-intro"');
    expect(intro).toContain("mj-deal-card");
    expect(intro).toContain("openingDealOrder");
    expect(intro).toContain("mj-die");
    expect(app).toContain("effectFromLog");
    expect(app).toContain("data-testid=\"effect\"");
    expect(app).toContain("shantenOf");
    expect(playerChip).toContain("data-testid=\"tenpai\"");
    expect(effects).toContain('kind: "chi"');
    expect(effects).toContain('kind: "peng"');
    expect(effects).toContain('word: "杠"');
    expect(effects).toContain('kind: "hu"');
    expect(effects).toContain('kind: "liuju"');
  });

  it("背景音乐和音效分开开关并分别记忆", () => {
    expect(app).toContain('data-audio="bgm"');
    expect(app).toContain('data-audio="sfx"');
    expect(app).toContain("aria-label=\"背景音乐开关\"");
    expect(app).toContain("aria-label=\"音效开关\"");
    expect(modals).toContain('data-audio="bgm-setting"');
    expect(modals).toContain('data-audio="sfx-setting"');
    expect(audio).toContain("bgm.mp3");
    expect(audio).toContain('data-mahjong-music');
    expect(audio).toContain("this.settings.bgm");
    expect(audio).toContain("this.settings.sfx");
    expect(audio).toContain("pointerdown");
    expect(audio).toContain("touchstart");
  });

  it("牌局提供新局、续玩、难度、胡牌结算与最近出牌", () => {
    expect(app).toContain("新局");
    expect(modals).toContain("继续上一局");
    expect(modals).toContain("新开一局");
    expect(modals).toContain("发现未完成的对局");
    expect(modals).toContain("aria-label=\"电脑难度\"");
    expect(modals).toContain("DIFFICULTY_OPTIONS");
    expect(app).toContain("番种图鉴");
    expect(app).toContain("FanGuide");
    expect(app).not.toContain("toggle-log");
    expect(app).toContain("data-action=\"hu\"");
    expect(app).toContain("data-action=\"discard\"");
    expect(modals).toContain("番种明细");
    expect(modals).toContain("起和番（不含花牌）");
    expect(modals).toContain("荒牌流局");
    expect(modals).toContain("再来一局");
    expect(modals).toContain("重置比分");
    expect(app).toContain("saveGame");
    expect(app).toContain("loadSavedGame");
    expect(app).toContain("clearSavedGame");
  });

  it("网页返回大厅使用相对路径，桌面端不显示大厅入口", () => {
    expect(app).toContain("isTauriRuntime");
    expect(app).toContain('href="../"');
    expect(app).toContain("返回棋牌大厅");
  });

  it("亮出的副露完整压在弃牌上层，且不显示吃碰杠文字标签", () => {
    expect(css).toContain(".mj-zone .mj-river {\n  z-index: 1;");
    expect(css).toContain(".mj-zone .mj-melds {\n  z-index: 2;");
    expect(css).toContain(".mj-own__river {\n  z-index: 1;");
    expect(css).toContain(".mj-own__meld {\n  z-index: 2;");
    expect(css).not.toContain(".mj-table .mj-meld .mj-tile {\n  opacity: 0.82;");
    expect(tileFace).not.toContain('className="mj-meld__label"');
    expect(tileFace).toContain("aria-label={meldLabel(meld)}");
    expect(css).toMatch(/\.mj-own__meld \.mj-melds \{[^}]*gap: 4px;/s);
  });

  it("起手每家 1000 分，任一家输光后整场结束", () => {
    expect(modals).toContain("isMatchOver");
    expect(modals).toContain("整局结束");
    expect(modals).toContain("已输光");
    expect(modals).toContain("每人起手 1000 分");
    expect(modals).toContain("整局已结束；再来一局会重新从每人 1000 分开始");
    expect(app).toContain("isMatchOver");
  });

  it("Tauri 使用独立标识、端口 1440 和四麻窗口尺寸", () => {
    expect(tauri).toContain('"productName": "mahjong"');
    expect(tauri).toContain('"identifier": "com.david.mahjong"');
    expect(tauri).toContain('"devUrl": "http://localhost:1440"');
    expect(tauri).toContain('"title": "国标麻将 · 单机版"');
    expect(tauri).toContain('"width": 1280');
    expect(tauri).toContain('"height": 800');
    expect(tauri).toContain('"minWidth": 1024');
    expect(tauri).toContain('"minHeight": 720');
    expect(vite).toContain("port: 1440");
    expect(vite).toContain("port: 1441");
  });

  it("网页构建使用 /mahjong/ 子路径，桌面构建使用根路径", () => {
    expect(pkg.scripts["build:web"]).toContain("vite build --base=/mahjong/");
    expect(pkg.scripts.build).not.toContain("--base=/mahjong/");
  });

  it("大厅麻将卡片已是可点击的国标入口，并同步文案", () => {
    expect(lobby).toContain('href="mahjong/"');
    expect(lobby).not.toContain('class="game-card is-coming"');
    expect(lobby).not.toContain("血流不止");
    expect(lobby).toContain("国标麻将 · 八番起和 截和制");
    expect(lobby).toContain("斗地主、中国象棋、麻将三款游戏已开放");
    expect(lobby).toContain('href="doudizhu/"');
    expect(lobby).toContain('href="xiangqi/"');
    expect(rootReadme).toContain("mahjong/README.md");
    expect(rootReadme).toContain("麻将");
    expect(rootReadme).not.toContain("麻将卡片显示「敬请期待」");
    expect(lobbyReadme).toContain("mahjong/");
    expect(lobbyReadme).not.toContain("「麻将」不是链接");
  });

  it("15 位水浒人物语音包统计与清单一致", () => {
    expect(voiceLines).toHaveLength(43);
    expect(voiceLines.filter((line) => line.source === "doudizhu")).toHaveLength(0);
    expect(voiceLines.filter((line) => line.source === "generate")).toHaveLength(43);
    expect(voiceLines.find((line) => line.id === "tile_1s")?.text).toBe("幺鸡");
    expect(voiceLines.find((line) => line.id === "tile_5m")?.text).toBe("五万");
    expect(voiceLines.find((line) => line.id === "honor_east")?.text).toBe("东风");
    expect(voiceLines.find((line) => line.id === "honor_white")?.text).toBe("白板");
    expect(voiceLines.find((line) => line.id === "honor_red")?.text).toBe("红中");
    expect(voicePlan).toContain("每个角色 43 种");
    expect(voicePlan).toContain("15 个角色");
    expect(voicePlan).toContain("405 个文件");
    expect(voicePlan).toContain("645 个文件");
    expect(voicePlan).toContain("825 个文件");
    expect(voicePlan).toContain("43 条当前生效");
    expect(voicePlan).toContain("旧的 12 条数字/花色片段");
    expect(voicePlan).toContain("15 条现成 WAV");
    expect(voicePlan).toContain("每场第 1 局");
    expect(voicePlan).toContain("你 → 下家 → 对家 → 上家");
    expect(voicePlan).toContain("牌桌播报（已接入）");
    expect(voicePlan).toContain("由 MiniMax 生成");
    const synthesisRows = voiceSynthesis.trim().split(/\r?\n/);
    expect(synthesisRows).toHaveLength(646);
    expect(synthesisRows[1]).toBe(
      "songjiang,宋江,tile_1s,幺鸡,public/voice/songjiang/tile_1s.wav",
    );
    expect(synthesisRows[28]).toBe(
      "songjiang,宋江,honor_east,东风,public/voice/songjiang/honor_east.wav",
    );
    expect(synthesisRows[synthesisRows.length - 1]).toBe(
      "lishishi,李师师,action_guo,过,public/voice/lishishi/action_guo.wav",
    );
  });
});
