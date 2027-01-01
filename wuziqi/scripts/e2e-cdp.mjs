#!/usr/bin/env node
/**
 * 五子棋浏览器端到端测试（Chrome DevTools Protocol）。
 *
 * 启动：
 *   (cd /tmp/lobby && python3 -m http.server 8091)   # 大厅 index、assets 与 wuziqi/ 在同一根
 *   google-chrome --headless=new --remote-debugging-port=9222 \
 *     --user-data-dir=/tmp/chrome-wuziqi --no-sandbox --mute-audio about:blank
 *   BASE_URL=http://127.0.0.1:8091/ node scripts/e2e-cdp.mjs
 *
 * 环境变量：CDP_URL、BASE_URL、SCREENSHOT_DIR。
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:8091/";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;
const APP_URL = new URL("wuziqi/", BASE_URL).href;
const APP_ORIGIN = new URL(APP_URL).origin;
const AUDIO_SETTINGS_KEY = "wuziqi:audio:v1";

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
const consoleErrors = [];
const networkErrors = [];
const expectedClientErrors = [];
let expectClientFailure = false;
let navigationCounter = 0;

function check(condition, message) {
  if (!condition) {
    failures.push(message);
    console.log(`  ✗ ${message}`);
  }
}

function isExpectedClientFailure(text) {
  return (
    expectClientFailure &&
    /ERR_FAILED|Failed to load resource|Failed to fetch|rapfi-single-simd128/i.test(text)
  );
}

function recordConsoleError(text) {
  if (isExpectedClientFailure(text)) {
    expectedClientErrors.push(text);
    return;
  }
  consoleErrors.push(text);
}

async function connect() {
  const response = await fetch(`${CDP_URL}/json/new?about:blank`, { method: "PUT" });
  if (!response.ok) throw new Error(`无法创建 CDP 页面：HTTP ${response.status}`);
  const target = await response.json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const pausedRequests = [];

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
      else resolve(message.result);
      return;
    }
    if (message.method === "Fetch.requestPaused") {
      pausedRequests.push(message.params);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params.exceptionDetails;
      recordConsoleError(details.exception?.description ?? details.text ?? "page exception");
    } else if (
      message.method === "Runtime.consoleAPICalled" &&
      (message.params.type === "error" || message.params.type === "assert")
    ) {
      recordConsoleError(
        message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" "),
      );
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      recordConsoleError(message.params.entry.text);
    } else if (message.method === "Network.responseReceived") {
      const response = message.params.response;
      if (response.status >= 400) {
        if (isExpectedClientFailure(response.url)) expectedClientErrors.push(`${response.status} ${response.url}`);
        else networkErrors.push(`${response.status} ${response.url}`);
      }
    } else if (message.method === "Network.loadingFailed") {
      if (message.params.errorText === "net::ERR_ABORTED") return;
      const text = `loadingFailed ${message.params.errorText} ${message.params.requestId}`;
      if (isExpectedClientFailure(message.params.errorText)) expectedClientErrors.push(text);
      else networkErrors.push(text);
    }
  });

  function send(method, params = {}) {
    const id = nextId++;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  }

  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) {
      throw new Error(
        `页面脚本出错：${response.exceptionDetails.exception?.description ?? response.exceptionDetails.text}`,
      );
    }
    return response.result.value;
  }

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Log.enable");
  await send("Network.enable");
  return { target, socket, send, evaluate, pausedRequests };
}

async function waitFor(evaluate, expression, timeoutMs = 15000) {
  const started = Date.now();
  for (;;) {
    try {
      const value = await evaluate(expression);
      if (value) return value;
    } catch {
      /* 导航中 document 可能暂时不可用 */
    }
    if (Date.now() - started >= timeoutMs) return null;
    await sleep(80);
  }
}

async function waitForPaused(cdp, timeoutMs = 8000) {
  const started = Date.now();
  for (;;) {
    if (cdp.pausedRequests.length > 0) return cdp.pausedRequests.shift();
    if (Date.now() - started >= timeoutMs) return null;
    await sleep(40);
  }
}

async function clearOriginStorage(cdp) {
  try {
    await cdp.send("Storage.clearDataForOrigin", {
      origin: APP_ORIGIN,
      storageTypes: "local_storage",
    });
  } catch {
    try {
      await cdp.evaluate("localStorage.clear()");
    } catch {
      /* 当前页面可能还没有可用的 localStorage */
    }
  }
}

async function navigate(cdp, url, selector, options = {}) {
  const target = new URL(url);
  const token = `${Date.now()}-${(navigationCounter += 1)}`;
  target.searchParams.set("e2e", token);
  if (!options.preserveStorage) await clearOriginStorage(cdp);
  await cdp.send("Page.navigate", { url: target.href });
  const loaded = await waitFor(
    cdp.evaluate,
    `location.search.includes(${JSON.stringify(token)}) && document.readyState === "complete"`,
  );
  if (!loaded) throw new Error(`导航超时：${url}`);
  if (selector) {
    const found = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
    );
    if (!found) throw new Error(`导航后找不到 ${selector}：${url}`);
  }
  await sleep(120);
  await cdp.evaluate(
    `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`,
  );
}

async function setViewport(cdp, width, height, options = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
    mobile: options.mobile ?? false,
    screenWidth: width,
    screenHeight: height,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: Boolean(options.touch),
    maxTouchPoints: options.touch ? 5 : 1,
  });
  await sleep(100);
}

async function screenshot(cdp, name) {
  if (!SCREENSHOT_DIR) return;
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  await writeFile(join(SCREENSHOT_DIR, name), Buffer.from(data, "base64"));
}

async function getSelectorCenter(cdp, selector) {
  return cdp.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    element.scrollIntoView({ block: "center", inline: "center" });
    const box = element.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
}

async function mouseClick(cdp, point) {
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: point.x,
    y: point.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: point.x,
    y: point.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await sleep(80);
}

async function clickSelector(cdp, selector) {
  const point = await getSelectorCenter(cdp, selector);
  if (!point) throw new Error(`找不到可点击元素：${selector}`);
  await mouseClick(cdp, point);
}

async function touchTap(cdp, point) {
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: point.x, y: point.y, id: 1, radiusX: 2, radiusY: 2, force: 1 }],
  });
  await sleep(45);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(160);
}

async function getBoardPoint(cdp, row, col) {
  return cdp.evaluate(`(() => {
    const svg = document.querySelector(".wuziqi-board");
    const box = svg.getBoundingClientRect();
    const size = Number(document.querySelector(".wuziqi-app").dataset.currentSize);
    const view = (size - 1) * 40 + 84;
    return {
      x: box.left + ((42 + ${col} * 40) / view) * box.width,
      y: box.top + ((42 + ${row} * 40) / view) * box.height,
    };
  })()`);
}

async function clickBoard(cdp, row, col) {
  const point = await getBoardPoint(cdp, row, col);
  await mouseClick(cdp, point);
}

/** 从棋盘上仍显示的棋子反推一个空交叉点，避免测试点到已有棋子。 */
async function findEmptyBoardPoint(cdp, candidates) {
  return cdp.evaluate(`(() => {
    const size = Number(document.querySelector(".wuziqi-app").dataset.currentSize);
    const occupied = new Set();
    for (const group of document.querySelectorAll(".wuziqi-stone")) {
      const vertex = Number(group.getAttribute("data-vertex"));
      if (Number.isInteger(vertex)) occupied.add(vertex);
    }
    for (const [row, col] of ${JSON.stringify(candidates)}) {
      if (!occupied.has(row * size + col)) return { row, col };
    }
    return null;
  })()`);
}

const appStateExpression = `(() => {
  const app = document.querySelector(".wuziqi-app");
  if (!app) return null;
  const music = document.querySelector('audio[data-wuziqi-music="true"]');
  return {
    mode: app.dataset.currentMode,
    difficulty: app.dataset.currentDifficulty,
    size: app.dataset.currentSize,
    phase: app.dataset.phase,
    turn: app.dataset.turn,
    moves: Number(app.dataset.moves),
    thinking: app.dataset.thinking,
    aiPaused: app.dataset.aiPaused,
    engine: app.dataset.engine,
    fallback: app.dataset.fallback,
    source: app.dataset.aiSource,
    stones: document.querySelectorAll(".wuziqi-stone").length,
    winning: document.querySelectorAll(".wuziqi-stone--win").length,
    winLine: Boolean(document.querySelector(".wuziqi-win-line")),
    lastStone: document.querySelector(".wuziqi-stone--last")?.getAttribute("data-vertex") ?? null,
    notice: document.querySelector(".wuziqi-notice")?.textContent ?? null,
    result: document.querySelector(".wuziqi-result")?.textContent?.replace(/\\s+/g, " ") ?? null,
    resultSeal: document.querySelector(".wuziqi-result-seal")?.textContent?.trim() ?? null,
    difficultyText: document.querySelector(".wuziqi-info p:nth-of-type(1) strong")?.textContent?.trim() ?? null,
    music: music
      ? { paused: music.paused, time: music.currentTime, src: music.currentSrc }
      : null,
    musicPressed: document.querySelector('[data-audio="music"]')?.getAttribute("aria-pressed"),
    sfxPressed: document.querySelector('[data-audio="sfx"]')?.getAttribute("aria-pressed"),
    boardTop: document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? null,
  };
})()`;

async function getState(cdp) {
  return cdp.evaluate(appStateExpression);
}

async function waitForMoves(cdp, moves, timeoutMs = 20000) {
  return waitFor(
    cdp.evaluate,
    `Number(document.querySelector(".wuziqi-app")?.dataset.moves ?? -1) === ${moves}`,
    timeoutMs,
  );
}

async function waitForSettled(cdp, moves, timeoutMs = 20000) {
  return waitFor(
    cdp.evaluate,
    `(() => {
      const app = document.querySelector(".wuziqi-app");
      return app && Number(app.dataset.moves) === ${moves} && app.dataset.thinking === "false";
    })()`,
    timeoutMs,
  );
}

async function waitForModal(cdp, selector, timeoutMs = 5000) {
  return waitFor(cdp.evaluate, `Boolean(document.querySelector(${JSON.stringify(selector)}))`, timeoutMs);
}

async function testLobby(cdp) {
  console.log("→ 大厅入口");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, BASE_URL, ".game-card");
  const lobby = await cdp.evaluate(`(() => {
    const wuziqi = document.querySelector('a.game-card[href="wuziqi/"]');
    const weiqi = document.querySelector('a.game-card[href="weiqi/"]');
    return {
      description: document.querySelector('meta[name="description"]')?.content ?? "",
      cardCount: document.querySelectorAll(".game-card").length,
      wuziqiTag: wuziqi?.tagName ?? null,
      wuziqiComing: wuziqi?.classList.contains("is-coming") ?? null,
      wuziqiDisabled: wuziqi?.getAttribute("aria-disabled") ?? null,
      wuziqiButton: wuziqi?.querySelector(".btn")?.textContent?.trim() ?? null,
      wuziqiText: wuziqi?.textContent?.replace(/\\s+/g, " ").trim() ?? "",
      weiqiTag: weiqi?.tagName ?? null,
    };
  })()`);
  check(lobby.description.includes("五子棋"), "大厅 meta description 没有提到五子棋");
  check(lobby.description.includes("均已开放"), "大厅 meta description 没有更新为全部开放");
  check(lobby.cardCount === 6, `大厅卡片数量异常：${lobby.cardCount}`);
  check(lobby.weiqiTag === "A", "原有围棋卡片不再是链接");
  check(lobby.wuziqiTag === "A", `五子棋卡片不是链接：${lobby.wuziqiTag}`);
  check(lobby.wuziqiComing === false, "五子棋卡片仍带 is-coming");
  check(lobby.wuziqiDisabled === null, "五子棋卡片仍有 aria-disabled");
  check(lobby.wuziqiButton === "开始游戏", `五子棋按钮文案异常：${lobby.wuziqiButton}`);
  check(lobby.wuziqiText.includes("五子棋"), "五子棋卡片缺少标题");
  await clickSelector(cdp, 'a.game-card[href="wuziqi/"]');
  const entered = await waitFor(
    cdp.evaluate,
    `location.pathname.startsWith("/wuziqi/") && Boolean(document.querySelector(".wuziqi-board"))`,
    10000,
  );
  check(Boolean(entered), "从大厅点击五子棋没有进入 /wuziqi/");
}

function layoutExpression() {
  return `(() => {
    const visible = (element) => {
      if (!element) return false;
      const style = getComputedStyle(element);
      return element.getClientRects().length > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const rect = (element) => {
      if (!element || !visible(element)) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
    };
    const intersects = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const board = rect(document.querySelector(".wuziqi-board"));
    const topbar = rect(document.querySelector(".wuziqi-topbar"));
    const stage = rect(document.querySelector(".wuziqi-stage"));
    const actions = rect(document.querySelector(".wuziqi-actions-panel"));
    const status = rect(document.querySelector(".wuziqi-status"));
    const info = rect(document.querySelector(".wuziqi-info"));
    const controlGroups = [...document.querySelectorAll(".wuziqi-controls .wuziqi-seg")].map(rect);
    const actionButtons = [...document.querySelectorAll(".wuziqi-actions-panel .wuziqi-action")].map(rect);
    const lens = document.querySelectorAll(".wuziqi-board text").length;
    return {
      innerWidth, innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      board, topbar, stage, actions, status, info,
      controlGroups, actionButtons, lens,
      boardOverlapsTopbar: intersects(board, topbar),
      boardOverlapsActions: intersects(board, actions),
      boardOverlapsStatus: intersects(board, status),
      boardOverlapsInfo: intersects(board, info),
      boardAspect: board ? board.width / board.height : null,
      actionRowVisible: actions ? actions.top >= -1 && actions.bottom <= innerHeight + 1 : false,
      boardInViewport: board ? board.left >= -1 && board.right <= innerWidth + 1 && board.top >= -1 && board.bottom <= innerHeight + 1 : false,
    };
  })()`;
}

async function testLayout(cdp) {
  console.log("→ 九个视口布局");
  for (const viewport of VIEWPORTS) {
    await setViewport(cdp, viewport.width, viewport.height);
    await navigate(cdp, APP_URL, ".wuziqi-board");
    await sleep(120);
    const metrics = await cdp.evaluate(layoutExpression());
    const label = `${viewport.width}×${viewport.height}`;
    check(metrics.scrollWidth <= metrics.innerWidth + 1, `${label} 出现横向溢出`);
    check(Boolean(metrics.board), `${label} 找不到棋盘`);
    check(metrics.boardInViewport, `${label} 棋盘超出视口`);
    check(
      metrics.boardAspect !== null && Math.abs(metrics.boardAspect - 1) < 0.02,
      `${label} 棋盘不是等比正方形（${metrics.boardAspect}）`,
    );
    check(metrics.actionRowVisible, `${label} 操作按钮不在首屏可达区域`);
    check(!metrics.boardOverlapsTopbar, `${label} 棋盘与顶栏重叠`);
    check(!metrics.boardOverlapsActions, `${label} 棋盘与操作按钮重叠`);
    check(!metrics.boardOverlapsStatus, `${label} 棋盘与状态面板重叠`);
    check(!metrics.boardOverlapsInfo, `${label} 棋盘与信息面板重叠`);
    check(metrics.controlGroups.length === 2, `${label} 难度/模式两组选择器不完整`);
    check(
      metrics.controlGroups.every((box) => box && box.right <= metrics.innerWidth + 1 && box.height >= 28),
      `${label} 顶栏选择器不可见或触控尺寸过小`,
    );
    check(
      metrics.actionButtons.length === 2 &&
        metrics.actionButtons.every((box) => box && box.height >= 40),
      `${label} 操作按钮缺失或触控高度不足`,
    );
    check(metrics.lens === 60, `${label} 棋盘坐标标签数量异常：${metrics.lens}`);
    console.log(`  ${label}: 棋盘 ${Math.round(metrics.board.width)}px，按钮在首屏内`);
    await screenshot(cdp, `wuziqi-${viewport.width}x${viewport.height}.png`);
  }
}

async function testSettingsModal(cdp) {
  console.log("→ 设置弹窗（320×568）");
  await setViewport(cdp, 320, 568);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-action="settings"]');
  const shown = await waitForModal(cdp, ".wuziqi-settings");
  check(Boolean(shown), "设置弹窗没有打开");
  const modal = await cdp.evaluate(`(() => {
    const element = document.querySelector(".wuziqi-settings");
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return {
      role: element.getAttribute("role"),
      ariaModal: element.getAttribute("aria-modal"),
      text: element.textContent.replace(/\\s+/g, " "),
      fits: box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1,
    };
  })()`);
  check(Boolean(modal), "找不到设置弹窗");
  if (modal) {
    check(modal.role === "dialog" && modal.ariaModal === "true", "设置弹窗不是模态对话框");
    check(modal.fits, "设置弹窗在 320×568 下超出视口");
    check(
      modal.text.includes("五子棋规则（无禁手）") &&
        modal.text.includes("Rapfi 0.44.01") &&
        modal.text.includes("晴窗闲弈"),
      "设置弹窗缺少规则、引擎或背景音乐说明",
    );
  }
  await clickSelector(cdp, '[data-action="close-settings"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".wuziqi-settings")`, 3000)),
    "设置弹窗没有关闭",
  );
}

async function testAiAndAudio(cdp) {
  console.log("→ 人机应手、三档难度、规则校验、悔棋、新局与音频");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  const musicExists = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('audio[data-wuziqi-music="true"]'))`,
    4000,
  );
  check(Boolean(musicExists), "页面没有创建背景音乐 audio 元素");
  const idleBlock = await cdp.evaluate(`(() => {
    const block = document.querySelector(".wuziqi-thinking");
    return {
      block: Boolean(block),
      progress: Boolean(block?.querySelector(".wuziqi-progress")),
      head: block?.querySelector(".wuziqi-thinking-head")?.textContent ?? "",
    };
  })()`);
  check(idleBlock.block && idleBlock.progress, "空闲时右侧思考/进度区域没有常显");
  check(idleBlock.head.includes("轮到你落子"), `空闲时右侧状态异常：${idleBlock.head}`);

  const startedAt = Date.now();
  await clickBoard(cdp, 7, 7);
  const replied = await waitForSettled(cdp, 2, 25000);
  const elapsed = Date.now() - startedAt;
  console.log(`  首次 AI 应手（含 Rapfi 加载）: ${elapsed}ms`);
  check(Boolean(replied), "电脑没有在 25 秒内应手");
  check(elapsed >= 790, `首次电脑应手过早：${elapsed}ms（应在人类落子后至少 800ms）`);
  const state = await getState(cdp);
  check(state.engine === "ready", `引擎没有就绪：${state.engine}`);
  check(state.source === "rapfi", `AI 没有使用 Rapfi：${state.source}`);
  check(state.fallback === "false", `首次应手不应降级：${state.fallback}`);
  check(state.stones === 2, `应手后棋子数量异常：${state.stones}`);
  check(state.lastStone !== null, "没有标记最后一手");
  const idleAfterReply = await cdp.evaluate(`(() => {
    const block = document.querySelector(".wuziqi-thinking");
    return {
      block: Boolean(block),
      progress: Boolean(block?.querySelector(".wuziqi-progress")),
      head: block?.querySelector(".wuziqi-thinking-head")?.textContent ?? "",
    };
  })()`);
  check(idleAfterReply.block && idleAfterReply.progress, "AI 应手后右侧思考/进度区域消失");
  check(idleAfterReply.head.includes("轮到你落子"), `应手后右侧状态异常：${idleAfterReply.head}`);
  const bgmPlaying = await waitFor(
    cdp.evaluate,
    `(() => {
      const music = document.querySelector('audio[data-wuziqi-music="true"]');
      return Boolean(music) && !music.paused && music.currentTime > 0.05;
    })()`,
    6000,
  );
  check(Boolean(bgmPlaying), "背景音乐没有实际播放（currentTime 没有前进）");
  check(
    state.music && state.music.src.includes("/wuziqi/audio/bgm.mp3"),
    `背景音乐地址不在 /wuziqi/audio/：${state.music?.src}`,
  );
  await screenshot(cdp, "wuziqi-play-desktop.png");

  // 点已有棋子的位置：规则层拒绝并给出提示。
  await clickBoard(cdp, 7, 7);
  const occupied = await waitFor(
    cdp.evaluate,
    `document.querySelector(".wuziqi-notice")?.textContent?.includes("此处已有棋子") ?? false`,
    3000,
  );
  check(Boolean(occupied), "点击已有棋子没有给出提示");
  check((await getState(cdp)).moves === 2, "点击已有棋子不应增加手数");

  // 悔棋：人机模式撤回电脑应手与玩家上一手。
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "悔棋没有回到空棋盘");
  check((await getState(cdp)).stones === 0, "悔棋后棋盘应清空");

  // 悔棋后再下，Rapfi 仍能应手。
  await clickBoard(cdp, 4, 4);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "悔棋后电脑没有再次应手");
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "第二次悔棋失败");

  // 新局确认：取消保留，确认清空。
  await clickBoard(cdp, 7, 7);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "新局确认测试前电脑没有应手");
  await clickSelector(cdp, '[data-action="new-game"]');
  check(Boolean(await waitForModal(cdp, ".wuziqi-confirm")), "有棋子的对局点新局没有确认弹窗");
  await clickSelector(cdp, '[data-confirm="no"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".wuziqi-confirm")`, 3000)),
    "取消新局后确认弹窗没有关闭",
  );
  check((await getState(cdp)).moves === 2, "取消新局后对局被误清空");
  await clickSelector(cdp, '[data-action="new-game"]');
  await waitForModal(cdp, ".wuziqi-confirm");
  await clickSelector(cdp, '[data-confirm="yes"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "确认新局后没有清空棋盘");
  check((await getState(cdp)).stones === 0, "确认新局后仍有棋子");

  // 背景音乐/落子音效开关。
  await clickSelector(cdp, '[data-audio="music"]');
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `document.querySelector('[data-audio="music"]')?.getAttribute("aria-pressed") === "false"`,
        3000,
      ),
    ),
    "背景音乐开关没有关掉",
  );
  check(
    Boolean(await waitFor(cdp.evaluate, `(() => { const m = document.querySelector('audio[data-wuziqi-music="true"]'); return m && m.paused; })()`, 3000)),
    "关闭音乐后音频仍在播放",
  );
  await clickSelector(cdp, '[data-audio="music"]');
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `document.querySelector('[data-audio="music"]')?.getAttribute("aria-pressed") === "true"`,
        3000,
      ),
    ),
    "背景音乐开关没有恢复",
  );
  await clickSelector(cdp, '[data-audio="sfx"]');
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `document.querySelector('[data-audio="sfx"]')?.getAttribute("aria-pressed") === "false"`,
        3000,
      ),
    ),
    "落子音效开关没有关掉",
  );
  await clickSelector(cdp, '[data-audio="sfx"]');
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `document.querySelector('[data-audio="sfx"]')?.getAttribute("aria-pressed") === "true"`,
        3000,
      ),
    ),
    "落子音效开关没有恢复",
  );

  // 三档难度都可选中，且界面说明随之变化。
  for (const [difficulty, label] of [
    ["easy", "入门"],
    ["normal", "普通"],
    ["hard", "高手"],
  ]) {
    await clickSelector(cdp, `[data-difficulty="${difficulty}"]`);
    check(
      Boolean(
        await waitFor(
          cdp.evaluate,
          `document.querySelector('[data-difficulty="${difficulty}"]')?.getAttribute("aria-pressed") === "true"`,
          3000,
        ),
      ),
      `难度 ${difficulty} 无法选中`,
    );
    const current = await getState(cdp);
    check(current.difficulty === difficulty, `难度 ${difficulty} 没有成为当前值`);
    check(current.difficultyText === label, `难度说明没有更新：${current.difficultyText}`);
  }
}

async function testLocalWinAndResult(cdp) {
  console.log("→ 本地双人：五连判胜、胜利金线、结果与重开");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-mode="local"]');
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `document.querySelector(".wuziqi-app")?.dataset.currentMode === "local"`,
        5000,
      ),
    ),
    "没有切换到本地双人",
  );

  const sequence = [
    [7, 3],
    [9, 3],
    [7, 4],
    [9, 4],
    [7, 5],
    [9, 5],
    [7, 6],
    [9, 6],
    [7, 7],
  ];
  for (let index = 0; index < sequence.length; index += 1) {
    const [row, col] = sequence[index];
    await clickBoard(cdp, row, col);
    if (index < sequence.length - 1) {
      check(Boolean(await waitForMoves(cdp, index + 1, 4000)), `本地落子第 ${index + 1} 手失败`);
    }
  }
  check(
    Boolean(await waitFor(cdp.evaluate, `document.querySelector(".wuziqi-app")?.dataset.phase === "ended"`, 5000)),
    "黑方五连后没有结束对局",
  );
  check(Boolean(await waitForModal(cdp, ".wuziqi-result")), "五连后没有出现结果弹窗");
  const state = await getState(cdp);
  check(state.moves === 9, `胜局手数应为 9，实际 ${state.moves}`);
  check(Boolean(state.result?.includes("黑方五连获胜")), `结果弹窗胜负异常：${state.result}`);
  check(Boolean(state.result?.includes("五子连珠") && state.result?.includes("9 手")), `结果说明异常：${state.result}`);
  check(state.resultSeal === "黑", `结果印章异常：${state.resultSeal}`);
  check(state.winning === 5, `胜利高亮棋子数应为 5，实际 ${state.winning}`);
  check(state.winLine === true, "缺少胜利金线");
  check(state.lastStone === "112", `最后一手应为 H8（112），实际 ${state.lastStone}`);
  const winningVertices = await cdp.evaluate(
    `[...document.querySelectorAll(".wuziqi-stone--win")].map((el) => Number(el.getAttribute("data-vertex"))).sort((a, b) => a - b)`,
  );
  check(
    JSON.stringify(winningVertices) === JSON.stringify([108, 109, 110, 111, 112]),
    `胜利棋子位置异常：${JSON.stringify(winningVertices)}`,
  );
  const moveNumbers = await cdp.evaluate(
    `[...document.querySelectorAll(".wuziqi-stone--win")].map((el) => Number(el.getAttribute("data-move"))).sort((a, b) => a - b)`,
  );
  check(JSON.stringify(moveNumbers) === JSON.stringify([1, 3, 5, 7, 9]), `手数编号异常：${JSON.stringify(moveNumbers)}`);
  check(
    await cdp.evaluate(`document.querySelector('[data-action="undo"]')?.disabled === true`),
    "结束对局后悔棋按钮应禁用",
  );
  await screenshot(cdp, "wuziqi-result-desktop.png");

  await clickSelector(cdp, '[data-action="view-board"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".wuziqi-result")`, 3000)),
    "结果弹窗没有关闭",
  );
  check(
    Boolean(await cdp.evaluate(`Boolean(document.querySelector(".wuziqi-result-summary"))`)),
    "关闭结果弹窗后没有结果摘要",
  );
  check(
    Boolean(await cdp.evaluate(`document.querySelector(".wuziqi-board-wrap")?.querySelectorAll(".wuziqi-stone--win").length === 5`)),
    "关闭结果弹窗后胜利高亮丢失",
  );

  // 结束后点新局应直接开始，无需确认；本地双人可悔棋回退一手。
  await clickSelector(cdp, '[data-action="new-game"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "结束对局后新局没有直接清空");
  await clickBoard(cdp, 7, 7);
  check(Boolean(await waitForMoves(cdp, 1, 4000)), "新局本地落子失败");
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 0, 4000)), "本地双人悔棋失败");
  check((await getState(cdp)).mode === "local", "新局没有保留本地双人模式");
}

async function testResignAndRematch(cdp) {
  console.log("→ 人机认输与再来一局");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-difficulty="easy"]');
  await clickBoard(cdp, 7, 7);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "认输测试前电脑没有应手");
  await clickSelector(cdp, '[data-action="resign"]');
  check(Boolean(await waitForModal(cdp, ".wuziqi-confirm")), "认输没有确认弹窗");
  await clickSelector(cdp, '[data-confirm="yes"]');
  check(Boolean(await waitForModal(cdp, ".wuziqi-result")), "认输后没有结果弹窗");
  const result = await getState(cdp);
  check(Boolean(result.result?.includes("白方中盘胜")), `认输结果异常：${result.result}`);
  check(Boolean(result.result?.includes("中盘认输")), `认输说明异常：${result.result}`);
  check(result.resultSeal === "白", `认输结果印章异常：${result.resultSeal}`);
  check(result.phase === "ended", "认输后对局没有结束");
  await clickSelector(cdp, '[data-action="rematch"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "再来一局没有开始新局");
  const fresh = await getState(cdp);
  check(fresh.phase === "playing" && fresh.mode === "ai", "再来一局没有保留人机模式");
  check(fresh.difficulty === "easy", "再来一局没有保留难度");
  check(fresh.stones === 0, "再来一局后仍有棋子");
}

async function testTouch(cdp) {
  console.log("→ 360×640 触摸落子");
  await setViewport(cdp, 360, 640, { mobile: true, touch: true, deviceScaleFactor: 2 });
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-difficulty="easy"]');
  await cdp.evaluate(`window.scrollTo(0, 0)`);
  await sleep(100);
  const point = await getBoardPoint(cdp, 7, 7);
  await touchTap(cdp, point);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "触摸落子后电脑没有应手");
  const scroll = await cdp.evaluate(`({
    y: window.scrollY,
    width: document.documentElement.scrollWidth,
    innerWidth,
    stones: document.querySelectorAll(".wuziqi-stone").length,
  })`);
  check(scroll.y === 0, "触摸落子不应带动页面滚动");
  check(scroll.width <= scroll.innerWidth + 1, "触摸模拟下出现横向溢出");
  check(scroll.stones === 2, "触摸落子后盘面棋子数量异常");
  await screenshot(cdp, "wuziqi-touch-360x640.png");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}

async function testCancelSearch(cdp) {
  console.log("→ 引擎加载进度、取消思考与棋盘抖动回归");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*rapfi-single-simd128.wasm*", requestStage: "Request" }],
  });
  const boardTopBefore = await cdp.evaluate(
    `document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  await clickBoard(cdp, 7, 7);
  const thinking = await waitFor(
    cdp.evaluate,
    `document.querySelector(".wuziqi-app")?.dataset.thinking === "true"`,
    5000,
  );
  const paused = await waitForPaused(cdp);
  check(Boolean(thinking), "点击后没有进入思考状态");
  check(Boolean(paused), "引擎 WASM 请求没有进入可取消的加载阶段");
  const boardTopThinking = await cdp.evaluate(
    `document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  check(
    Math.abs(boardTopThinking - boardTopBefore) <= 1,
    `思考/加载时棋盘发生位移：${boardTopBefore} → ${boardTopThinking}`,
  );
  const progress = await cdp.evaluate(`({
    stage: Boolean(document.querySelector(".wuziqi-stage-progress")),
    sidebar: Boolean(document.querySelector(".wuziqi-progress")),
    text: document.querySelector(".wuziqi-thinking-head")?.textContent ?? "",
    engine: document.querySelector(".wuziqi-app")?.dataset.engine,
  })`);
  check(!progress.stage, "棋盘上方状态栏应已移除");
  check(progress.sidebar, "加载引擎时右侧没有显示进度条/进度文案");
  check(progress.text.includes("加载") || progress.text.includes("思考"), `思考提示异常：${progress.text}`);
  check(progress.engine === "loading", `加载时引擎状态异常：${progress.engine}`);
  await clickSelector(cdp, '[data-action="cancel-ai"]');
  const cancelled = await waitFor(
    cdp.evaluate,
    `document.querySelector(".wuziqi-app")?.dataset.aiPaused === "true" &&
     document.querySelector(".wuziqi-app")?.dataset.thinking === "false"`,
    5000,
  );
  check(Boolean(cancelled), "取消思考后没有进入暂停状态");
  const boardTopCancelled = await cdp.evaluate(
    `document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  check(
    Math.abs(boardTopCancelled - boardTopBefore) <= 1,
    `取消思考后棋盘发生位移：${boardTopBefore} → ${boardTopCancelled}`,
  );
  const afterCancel = await getState(cdp);
  check(afterCancel.moves === 1, `取消思考后手数应停在 1，实际 ${afterCancel.moves}`);
  check(afterCancel.aiPaused === "true", "取消后 aiPaused 未置位");
  check(Boolean(afterCancel.notice?.includes("已取消电脑思考")), `取消提示异常：${afterCancel.notice}`);
  if (paused) {
    try {
      await cdp.send("Fetch.failRequest", { requestId: paused.requestId, errorReason: "Aborted" });
    } catch {
      /* 取消已经让请求中断 */
    }
  }
  await cdp.send("Fetch.disable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
  await clickSelector(cdp, '[data-action="resume-ai"]');
  check(Boolean(await waitForSettled(cdp, 2, 30000)), "让电脑继续后没有应手");
  const boardTopSettled = await cdp.evaluate(
    `document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  check(
    Math.abs(boardTopSettled - boardTopBefore) <= 1,
    `恢复思考并应手后棋盘发生位移：${boardTopBefore} → ${boardTopSettled}`,
  );
  const resumed = await getState(cdp);
  check(resumed.engine === "ready" && resumed.source === "rapfi", `恢复后引擎状态异常：${resumed.engine}/${resumed.source}`);
  check(resumed.fallback === "false", "恢复后不应处于降级状态");

  // 再下一手，确认引擎已热时每次思考也不会推动棋盘。
  const empty = await findEmptyBoardPoint(cdp, [
    [0, 0],
    [0, 14],
    [14, 0],
    [14, 14],
    [5, 5],
    [9, 9],
  ]);
  check(Boolean(empty), "找不到空交叉点");
  if (empty) {
    await clickBoard(cdp, empty.row, empty.col);
    check(Boolean(await waitForSettled(cdp, 4, 30000)), "热身后的第二手电脑没有应手");
    const boardTopSecond = await cdp.evaluate(
      `document.querySelector(".wuziqi-board")?.getBoundingClientRect().top ?? NaN`,
    );
    check(
      Math.abs(boardTopSecond - boardTopBefore) <= 1,
      `热身后再思考时棋盘发生位移：${boardTopBefore} → ${boardTopSecond}`,
    );
  }
}

async function testEngineFallback(cdp) {
  console.log("→ 引擎不可用时的本地简化 AI 降级");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*rapfi-single-simd128.wasm*", requestStage: "Request" }],
  });
  expectClientFailure = true;
  await clickBoard(cdp, 7, 7);
  const paused = await waitForPaused(cdp);
  check(Boolean(paused), "引擎故障测试没有拦截到 WASM 请求");
  if (paused) {
    try {
      await cdp.send("Fetch.failRequest", { requestId: paused.requestId, errorReason: "Failed" });
    } catch {
      /* 忽略 */
    }
  }
  const replied = await waitForSettled(cdp, 2, 25000);
  check(Boolean(replied), "引擎失败后本地简化 AI 没有应手");
  const state = await getState(cdp);
  check(state.source === "fallback" && state.fallback === "true", `降级状态异常：${state.source}/${state.fallback}`);
  check(state.engine === "fallback", `降级后引擎标记异常：${state.engine}`);
  check(state.stones === 2, `降级后棋子数量异常：${state.stones}`);
  await sleep(500);
  expectClientFailure = false;
  await cdp.send("Fetch.disable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
}

async function testHardAndEasyDifficulty(cdp) {
  console.log("→ 高手/入门 Rapfi 应手");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-difficulty="hard"]');
  const hardStarted = Date.now();
  await clickBoard(cdp, 7, 7);
  check(Boolean(await waitForSettled(cdp, 2, 30000)), "高手 Rapfi 没有在 30 秒内应手");
  console.log(`  高手首手（含 Rapfi 加载）: ${Date.now() - hardStarted}ms`);
  let state = await getState(cdp);
  check(state.engine === "ready", `高手引擎没有就绪：${state.engine}`);
  check(state.source === "rapfi", `高手没有使用 Rapfi：${state.source}`);
  check(state.fallback === "false", `高手模式意外降级：${state.fallback}`);
  check(state.stones === 2, `高手应手后棋子数量异常：${state.stones}`);
  check(state.difficultyText === "高手", `高手说明异常：${state.difficultyText}`);

  const empty = await findEmptyBoardPoint(cdp, [
    [0, 0],
    [0, 14],
    [14, 0],
    [14, 14],
    [4, 4],
    [10, 10],
  ]);
  check(Boolean(empty), "找不到空交叉点");
  if (empty) {
    await clickSelector(cdp, '[data-difficulty="easy"]');
    const easyStarted = Date.now();
    await clickBoard(cdp, empty.row, empty.col);
    check(Boolean(await waitForSettled(cdp, 4, 30000)), "入门 Rapfi 没有在 30 秒内应手");
    const easyElapsed = Date.now() - easyStarted;
    console.log(`  入门应手（引擎已热）: ${easyElapsed}ms`);
    check(easyElapsed >= 790, `入门应手过早：${easyElapsed}ms（应在人类落子后至少 800ms）`);
    state = await getState(cdp);
    check(state.source === "rapfi" && state.fallback === "false", `入门应手来源异常：${state.source}/${state.fallback}`);
    check(state.difficultyText === "入门", `入门说明异常：${state.difficultyText}`);
    check(state.moves === 4, `难度切换后手数异常：${state.moves}`);
  }
}

async function testAudioPersistence(cdp) {
  console.log("→ 音乐/音效开关持久化");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, APP_URL, ".wuziqi-board");
  await clickSelector(cdp, '[data-audio="music"]');
  await clickSelector(cdp, '[data-audio="sfx"]');
  const off = await getState(cdp);
  check(off.musicPressed === "false" && off.sfxPressed === "false", "两个声音开关没有都关闭");
  const stored = await cdp.evaluate(`localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)})`);
  check(
    stored !== null && JSON.parse(stored).music === false && JSON.parse(stored).sfx === false,
    `声音设置没有写入本地存储：${stored}`,
  );
  await navigate(cdp, APP_URL, ".wuziqi-board", { preserveStorage: true });
  const reloaded = await getState(cdp);
  check(reloaded.musicPressed === "false" && reloaded.sfxPressed === "false", "刷新后声音设置没有恢复");
  await clickSelector(cdp, '[data-audio="music"]');
  await clickSelector(cdp, '[data-audio="sfx"]');
  const on = await getState(cdp);
  check(on.musicPressed === "true" && on.sfxPressed === "true", "声音开关无法恢复开启");
  check(
    Boolean(
      await waitFor(
        cdp.evaluate,
        `(() => {
          const music = document.querySelector('audio[data-wuziqi-music="true"]');
          return Boolean(music) && !music.paused;
        })()`,
        6000,
      ),
    ),
    "重新开启音乐后没有播放",
  );
}

async function main() {
  if (SCREENSHOT_DIR) await mkdir(SCREENSHOT_DIR, { recursive: true });
  const cdp = await connect();
  try {
    await testLobby(cdp);
    await testLayout(cdp);
    await testSettingsModal(cdp);
    await testAiAndAudio(cdp);
    await testLocalWinAndResult(cdp);
    await testResignAndRematch(cdp);
    await testTouch(cdp);
    await testCancelSearch(cdp);
    await testEngineFallback(cdp);
    await testHardAndEasyDifficulty(cdp);
    await testAudioPersistence(cdp);
  } catch (error) {
    failures.push(`测试中断：${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
  } finally {
    try {
      await cdp.send("Fetch.disable");
    } catch {
      /* 可能未启用 */
    }
    cdp.socket.close();
    try {
      await fetch(`${CDP_URL}/json/close/${cdp.target.id}`);
    } catch {
      /* 忽略清理失败 */
    }
  }

  if (consoleErrors.length > 0) {
    failures.push(`console error ${consoleErrors.length} 条`);
    for (const text of consoleErrors.slice(0, 8)) console.log(`  console error: ${text}`);
  }
  if (networkErrors.length > 0) {
    failures.push(`网络错误 ${networkErrors.length} 条`);
    for (const text of networkErrors.slice(0, 8)) console.log(`  network error: ${text}`);
  }
  if (expectedClientErrors.length > 0) {
    console.log(`  已预期引擎故障测试错误 ${expectedClientErrors.length} 条`);
  }

  if (failures.length > 0) {
    console.log(`\n失败 ${failures.length} 项：`);
    for (const failure of failures) console.log(`  - ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log("\n全部通过 ✓");
  console.log("  - 大厅入口、九个视口、设置弹窗");
  console.log("  - Rapfi 三档应手、悔棋、新局、认输、再来一局");
  console.log("  - 本地双人五连判胜、胜利金线、手数编号、结果弹窗");
  console.log("  - 加载进度、取消/恢复、引擎加载/思考前后棋盘不抖动");
  console.log("  - Rapfi 失败时本地简化 AI 降级");
  console.log("  - 360×640 触摸落子、音乐/音效持久化");
}

await main();
