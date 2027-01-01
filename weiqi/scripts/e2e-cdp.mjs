#!/usr/bin/env node
/**
 * 围棋浏览器冒烟/端到端测试（CDP）。
 *
 * 覆盖：
 * - 大厅「围棋」卡片已开放（五子棋仍为敬请期待）；
 * - 九个视口（320×568、360×640、390×844、568×320、667×375、844×390、
 *   768×1024、1024×768、1280×800）棋盘/顶栏/操作按钮不互相遮挡、不横向溢出，
 *   矮横屏棋盘利用高度、侧栏可滚动；
 * - 19 路落子、GNU Go Worker 引擎应手、AI 返回值经规则层校验、棋声与 BGM；
 * - 停一手/双停数目/确认数目/结果弹窗/认输/重开/悔棋/新局确认；
 * - 提子、提子动画、提子计数；
 * - 9/13 路切换、双人模式、触摸落子；
 * - 引擎加载进度、取消思考、恢复思考、引擎不可用降级；
 * - 音乐/音效开关与跨刷新持久化；
 * - 全程无 console error、无 404（降级测试中预期的一次 WASM 请求失败除外）。
 *
 * 用法：
 *   google-chrome --headless=new --remote-debugging-port=9222 \
 *     --user-data-dir=/tmp/chrome-weiqi --no-sandbox --mute-audio about:blank &
 *   cd weiqi && pnpm build:web
 *   把 dist/ 放到静态服务器的 weiqi/ 下，并把 game_lobby 的 index.html、assets
 *   放在同级根目录；例如：
 *     (cd /tmp/weiqi-preview && python3 -m http.server 8091)
 *   BASE_URL=http://127.0.0.1:8091/ node scripts/e2e-cdp.mjs
 *
 * 环境变量：CDP_URL、BASE_URL、SCREENSHOT_DIR。
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:8091/";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;
const APP_URL = new URL("weiqi/", BASE_URL).href;
const APP_ORIGIN = new URL(APP_URL).origin;
const AUDIO_SETTINGS_KEY = "weiqi:audio:v1";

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
    /ERR_FAILED|Failed to load resource|Failed to fetch|gnugo-core\.wasm|katago_b10c128_int8/i.test(
      text,
    )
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
    const svg = document.querySelector(".weiqi-board");
    const box = svg.getBoundingClientRect();
    const size = Number(document.querySelector(".weiqi-app").dataset.currentSize);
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
    const size = Number(document.querySelector(".weiqi-app").dataset.currentSize);
    const occupied = new Set();
    for (const group of document.querySelectorAll(".weiqi-stone")) {
      const match = /translate\\(([-0-9.]+) ([-0-9.]+)\\)/.exec(group.getAttribute("transform") || "");
      if (!match) continue;
      const col = Math.round((Number(match[1]) - 42) / 40);
      const row = Math.round((Number(match[2]) - 42) / 40);
      if (row >= 0 && row < size && col >= 0 && col < size) occupied.add(row * size + col);
    }
    for (const [row, col] of ${JSON.stringify(candidates)}) {
      if (!occupied.has(row * size + col)) return { row, col };
    }
    return null;
  })()`);
}

const appStateExpression = `(() => {
  const app = document.querySelector(".weiqi-app");
  if (!app) return null;
  const music = document.querySelector('audio[data-weiqi-music="true"]');
  return {
    mode: app.dataset.currentMode,
    size: app.dataset.currentSize,
    phase: app.dataset.phase,
    turn: app.dataset.turn,
    moves: Number(app.dataset.moves),
    thinking: app.dataset.thinking,
    aiPaused: app.dataset.aiPaused,
    engine: app.dataset.engine,
    engineKind: app.dataset.engineKind,
    kataGoFallback: app.dataset.katagoFallback,
    source: app.dataset.aiSource,
    stones: document.querySelectorAll(".weiqi-stone").length,
    capturesBlack: Number(document.querySelector('[data-captures="black"]')?.textContent ?? "0"),
    capturesWhite: Number(document.querySelector('[data-captures="white"]')?.textContent ?? "0"),
    notice: document.querySelector(".weiqi-notice")?.textContent ?? null,
    scoring: Boolean(document.querySelector(".weiqi-scoring")),
    result: document.querySelector(".weiqi-result")?.textContent?.replace(/\\s+/g, " ") ?? null,
    music: music
      ? { paused: music.paused, time: music.currentTime, src: music.currentSrc }
      : null,
    musicPressed: document.querySelector('[data-audio="music"]')?.getAttribute("aria-pressed"),
    sfxPressed: document.querySelector('[data-audio="sfx"]')?.getAttribute("aria-pressed"),
  };
})()`;

async function getState(cdp) {
  return cdp.evaluate(appStateExpression);
}

async function waitForMoves(cdp, moves, timeoutMs = 20000) {
  return waitFor(
    cdp.evaluate,
    `Number(document.querySelector(".weiqi-app")?.dataset.moves ?? -1) === ${moves}`,
    timeoutMs,
  );
}

async function waitForSettled(cdp, moves, timeoutMs = 20000) {
  return waitFor(
    cdp.evaluate,
    `(() => {
      const app = document.querySelector(".weiqi-app");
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
    const weiqi = document.querySelector('.game-card[href="weiqi/"]');
    const wuziqi = [...document.querySelectorAll(".game-card")].find((card) =>
      card.textContent.includes("五子棋"),
    );
    return {
      description: document.querySelector('meta[name="description"]')?.content ?? "",
      weiqiTag: weiqi?.tagName ?? null,
      weiqiComing: weiqi?.classList.contains("is-coming") ?? null,
      weiqiDisabled: weiqi?.getAttribute("aria-disabled") ?? null,
      weiqiButton: weiqi?.querySelector(".btn")?.textContent?.trim() ?? null,
      wuziqiTag: wuziqi?.tagName ?? null,
      wuziqiComing: wuziqi?.classList.contains("is-coming") ?? null,
      wuziqiButton: wuziqi?.querySelector(".btn")?.textContent?.trim() ?? null,
      wuziqiText: wuziqi?.textContent?.replace(/\\s+/g, " ").trim() ?? "",
    };
  })()`);
  check(lobby.description.includes("均已开放"), "大厅 meta description 没有更新为全部开放");
  check(lobby.description.includes("围棋") && lobby.description.includes("五子棋"), "大厅 meta description 缺少围棋/五子棋");
  check(lobby.weiqiTag === "A", `围棋卡片不是链接：${lobby.weiqiTag}`);
  check(lobby.weiqiComing === false, "围棋卡片仍带 is-coming");
  check(lobby.weiqiDisabled === null, "围棋卡片仍有 aria-disabled");
  check(lobby.weiqiButton === "开始游戏", `围棋按钮文案异常：${lobby.weiqiButton}`);
  check(lobby.wuziqiTag === "A", `五子棋卡片不是链接：${lobby.wuziqiTag}`);
  check(lobby.wuziqiComing === false, "五子棋卡片仍带 is-coming");
  check(lobby.wuziqiButton === "开始游戏", `五子棋按钮文案异常：${lobby.wuziqiButton}`);
  await clickSelector(cdp, 'a.game-card[href="weiqi/"]');
  const entered = await waitFor(
    cdp.evaluate,
    `location.pathname.startsWith("/weiqi/") && Boolean(document.querySelector(".weiqi-board"))`,
    10000,
  );
  check(Boolean(entered), "从大厅点击围棋没有进入 /weiqi/");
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
    const board = rect(document.querySelector(".weiqi-board"));
    const topbar = rect(document.querySelector(".weiqi-topbar"));
    const stage = rect(document.querySelector(".weiqi-stage"));
    const actions = rect(document.querySelector(".weiqi-actions-panel")) || rect(document.querySelector(".weiqi-scoring"));
    const status = rect(document.querySelector(".weiqi-status"));
    const info = rect(document.querySelector(".weiqi-info"));
    const controlGroups = [...document.querySelectorAll(".weiqi-controls .weiqi-seg")].map(rect);
    const actionButtons = [...document.querySelectorAll(".weiqi-actions-panel .weiqi-action, .weiqi-scoring .weiqi-action")].map(rect);
    const lens = [...document.querySelectorAll(".weiqi-board text")].length;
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
    await navigate(cdp, APP_URL, ".weiqi-board");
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
    check(metrics.controlGroups.length === 3, `${label} 棋盘/难度/模式三组选择器不完整`);
    check(
      metrics.controlGroups.every((box) => box && box.right <= metrics.innerWidth + 1 && box.height >= 28),
      `${label} 顶栏选择器不可见或触控尺寸过小`,
    );
    check(
      metrics.actionButtons.length === 3 &&
        metrics.actionButtons.every((box) => box && box.height >= 40),
      `${label} 操作按钮缺失或触控高度不足`,
    );
    console.log(`  ${label}: 棋盘 ${Math.round(metrics.board.width)}px，按钮在首屏内`);
    await screenshot(cdp, `weiqi-${viewport.width}x${viewport.height}.png`);
  }
}

async function testSettingsModal(cdp) {
  console.log("→ 设置弹窗（320×568）");
  await setViewport(cdp, 320, 568);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-action="settings"]');
  const shown = await waitForModal(cdp, ".weiqi-settings");
  check(Boolean(shown), "设置弹窗没有打开");
  const modal = await cdp.evaluate(`(() => {
    const element = document.querySelector(".weiqi-settings");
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
    check(modal.text.includes("中国规则") && modal.text.includes("GNU Go 3.8.1"), "设置弹窗缺少规则/引擎说明");
  }
  await clickSelector(cdp, '[data-action="close-settings"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".weiqi-settings")`, 3000)),
    "设置弹窗没有关闭",
  );
}

async function testAiAndAudio(cdp) {
  console.log("→ 人机应手、规则校验、悔棋、新局确认");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  const musicExists = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('audio[data-weiqi-music="true"]'))`,
    4000,
  );
  check(Boolean(musicExists), "页面没有创建背景音乐 audio 元素");
  const idleBlock = await cdp.evaluate(`(() => {
    const block = document.querySelector(".weiqi-thinking");
    return {
      block: Boolean(block),
      progress: Boolean(block?.querySelector(".weiqi-progress")),
      head: block?.querySelector(".weiqi-thinking-head")?.textContent ?? "",
    };
  })()`);
  check(idleBlock.block && idleBlock.progress, "空闲时右侧思考/进度区域没有常显");
  check(idleBlock.head.includes("轮到你落子"), `空闲时右侧状态异常：${idleBlock.head}`);
  const startedAt = Date.now();
  await clickBoard(cdp, 9, 9);
  const replied = await waitForSettled(cdp, 2, 25000);
  const elapsed = Date.now() - startedAt;
  check(Boolean(replied), "电脑没有在 25 秒内应手");
  console.log(`  首次 AI 应手（含引擎加载）: ${elapsed}ms`);
  check(elapsed >= 790, `首次电脑应手过早：${elapsed}ms（应在人类落子后至少 800ms）`);
  const state = await getState(cdp);
  check(state.engine === "ready", `引擎没有就绪：${state.engine}`);
  check(state.source === "gnugo", `AI 没有使用 GNU Go：${state.source}`);
  check(state.stones === 2, `应手后棋子数量异常：${state.stones}`);
  check(state.capturesBlack === 0 && state.capturesWhite === 0, "无提子时提子数应保持 0");
  const idleAfterReply = await cdp.evaluate(`(() => {
    const block = document.querySelector(".weiqi-thinking");
    return {
      block: Boolean(block),
      progress: Boolean(block?.querySelector(".weiqi-progress")),
      head: block?.querySelector(".weiqi-thinking-head")?.textContent ?? "",
    };
  })()`);
  check(idleAfterReply.block && idleAfterReply.progress, "AI 应手后右侧思考/进度区域消失");
  check(idleAfterReply.head.includes("轮到你落子"), `应手后右侧状态异常：${idleAfterReply.head}`);
  const bgmPlaying = await waitFor(
    cdp.evaluate,
    `(() => {
      const music = document.querySelector('audio[data-weiqi-music="true"]');
      return Boolean(music) && !music.paused && music.currentTime > 0.05;
    })()`,
    6000,
  );
  check(Boolean(bgmPlaying), "背景音乐没有实际播放（currentTime 没有前进）");
  check(
    state.music && state.music.src.includes("/weiqi/audio/bgm.mp3"),
    `背景音乐地址不在 /weiqi/audio/：${state.music?.src}`,
  );
  await screenshot(cdp, "weiqi-play-desktop.png");

  // 点已有棋子的位置：规则层拒绝并给出提示。
  await clickBoard(cdp, 9, 9);
  const occupied = await waitFor(
    cdp.evaluate,
    `document.querySelector(".weiqi-notice")?.textContent?.includes("此处已有棋子") ?? false`,
    3000,
  );
  check(Boolean(occupied), "点击已有棋子没有给出提示");
  check((await getState(cdp)).moves === 2, "点击已有棋子不应增加手数");

  // 悔棋：人机模式应撤回电脑应手和玩家上一手。
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "悔棋没有回到空棋盘");
  check((await getState(cdp)).stones === 0, "悔棋后棋盘应清空");

  // 悔棋后再下，引擎仍能应手（引擎状态被规则层重新同步）。
  await clickBoard(cdp, 4, 4);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "悔棋后电脑没有再次应手");
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "第二次悔棋失败");

  // 新局确认：取消后保留对局；确认后清空。
  await clickBoard(cdp, 9, 9);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "新局确认测试前电脑没有应手");
  await clickSelector(cdp, '[data-action="new-game"]');
  check(Boolean(await waitForModal(cdp, ".weiqi-confirm")), "有棋子的对局点新局没有确认弹窗");
  await clickSelector(cdp, '[data-confirm="no"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".weiqi-confirm")`, 3000)),
    "取消新局后确认弹窗没有关闭",
  );
  check((await getState(cdp)).moves === 2, "取消新局后对局被误清空");
  await clickSelector(cdp, '[data-action="new-game"]');
  await waitForModal(cdp, ".weiqi-confirm");
  await clickSelector(cdp, '[data-confirm="yes"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "确认新局后没有清空棋盘");
  check((await getState(cdp)).stones === 0, "确认新局后仍有棋子");

  // 背景音乐/音效开关。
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
    Boolean(await waitFor(cdp.evaluate, `(() => { const m = document.querySelector('audio[data-weiqi-music="true"]'); return m && m.paused; })()`, 3000)),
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

  // 9/13/19 路切换与坐标数量。
  await clickSelector(cdp, '[data-size="9"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "9"`, 5000)),
    "没有切换到 9 路",
  );
  check(
    (await cdp.evaluate(`document.querySelectorAll(".weiqi-board text").length`)) === 36,
    "9 路棋盘坐标标签数量异常",
  );
  await clickSelector(cdp, '[data-size="13"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "13"`, 5000)),
    "没有切换到 13 路",
  );
  check(
    (await cdp.evaluate(`document.querySelectorAll(".weiqi-board text").length`)) === 52,
    "13 路棋盘坐标标签数量异常",
  );
  await clickSelector(cdp, '[data-size="19"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "19"`, 5000)),
    "没有切换回 19 路",
  );
  check(
    (await cdp.evaluate(`document.querySelectorAll(".weiqi-board text").length`)) === 76,
    "19 路棋盘坐标标签数量异常",
  );

  // 难度三档。
  for (const difficulty of ["easy", "normal", "hard"]) {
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
  }
}

async function testLocalCaptureAndScoring(cdp) {
  console.log("→ 本地双人：提子、提子动画、数目、结果");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-size="9"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "9"`, 5000);
  await clickSelector(cdp, '[data-mode="local"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentMode === "local"`, 5000);

  // 黑 (3,5)、白 (4,5)、黑 (5,5)、白 (0,0)、黑 (4,4)、白 (0,1)、黑 (4,6) 提掉白 (4,5)。
  const captureSequence = [
    [3, 5],
    [4, 5],
    [5, 5],
    [0, 0],
    [4, 4],
    [0, 1],
    [4, 6],
  ];
  for (let index = 0; index < captureSequence.length; index += 1) {
    const [row, col] = captureSequence[index];
    await clickBoard(cdp, row, col);
    if (index < captureSequence.length - 1) {
      check(Boolean(await waitForMoves(cdp, index + 1, 4000)), `本地落子第 ${index + 1} 手失败`);
    }
  }
  check(Boolean(await waitForMoves(cdp, 7, 5000)), "提子序列没有走完 7 手");
  const captureState = await getState(cdp);
  check(captureState.capturesBlack === 1, `黑方提子数应为 1，实际 ${captureState.capturesBlack}`);
  check(captureState.stones === 6, `提子后盘面棋子数应为 6，实际 ${captureState.stones}`);
  const captureFx = await waitFor(
    cdp.evaluate,
    `document.querySelectorAll(".weiqi-captured-stone").length > 0`,
    500,
  );
  check(Boolean(captureFx), "提子时没有播放提子动画");

  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 6, 4000)), "提子后不能悔棋");
  const undoState = await getState(cdp);
  check(undoState.capturesBlack === 0, "悔棋后提子数没有恢复");
  check(undoState.stones === 6, `悔棋后应恢复被提的白子并撤回最后一手（实际 ${undoState.stones} 子）`);

  // 新开一局，走双停数目。
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-size="9"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "9"`, 5000);
  await clickSelector(cdp, '[data-mode="local"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentMode === "local"`, 5000);
  await clickBoard(cdp, 2, 2);
  await waitForMoves(cdp, 1, 4000);
  await clickBoard(cdp, 6, 6);
  await waitForMoves(cdp, 2, 4000);
  await clickSelector(cdp, '[data-action="pass"]');
  await waitForMoves(cdp, 3, 4000);
  await clickSelector(cdp, '[data-action="pass"]');
  check(
    Boolean(
      await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.phase === "scoring"`, 5000),
    ),
    "连续两次停一手没有进入数目阶段",
  );
  check(
    (await cdp.evaluate(`document.querySelectorAll(".weiqi-scoring .weiqi-action").length`)) === 2,
    "数目阶段操作按钮缺失",
  );
  const scoringPreview = await cdp.evaluate(`document.querySelector(".weiqi-score-preview")?.textContent ?? ""`);
  check(scoringPreview.includes("黑 1 目") && scoringPreview.includes("白 8.5 目"), `数目预览异常：${scoringPreview}`);
  await screenshot(cdp, "weiqi-scoring-desktop.png");
  await clickSelector(cdp, '[data-action="confirm-score"]');
  check(Boolean(await waitForModal(cdp, ".weiqi-result")), "确认数目后没有出现结果弹窗");
  const result = await getState(cdp);
  check(Boolean(result.result?.includes("白方胜 7.5 目")), `结果弹窗胜负异常：${result.result}`);
  await screenshot(cdp, "weiqi-result-desktop.png");
  await clickSelector(cdp, '[data-action="view-board"]');
  check(
    Boolean(await waitFor(cdp.evaluate, `!document.querySelector(".weiqi-result")`, 3000)),
    "结果弹窗没有关闭",
  );
  check(
    Boolean(await cdp.evaluate(`Boolean(document.querySelector(".weiqi-result-summary"))`)),
    "关闭结果弹窗后没有结果摘要",
  );
}

async function testResignAndRematch(cdp) {
  console.log("→ 人机认输与再来一局");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-size="9"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "9"`, 5000);
  await clickSelector(cdp, '[data-difficulty="easy"]');
  await clickBoard(cdp, 4, 4);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "认输测试前电脑没有应手");
  await clickSelector(cdp, '[data-action="resign"]');
  check(Boolean(await waitForModal(cdp, ".weiqi-confirm")), "认输没有确认弹窗");
  await clickSelector(cdp, '[data-confirm="yes"]');
  check(Boolean(await waitForModal(cdp, ".weiqi-result")), "认输后没有结果弹窗");
  const result = await getState(cdp);
  check(Boolean(result.result?.includes("白方中盘胜")), `认输结果异常：${result.result}`);
  await clickSelector(cdp, '[data-action="rematch"]');
  check(Boolean(await waitForMoves(cdp, 0, 5000)), "再来一局没有开始新局");
  const fresh = await getState(cdp);
  check(fresh.phase === "playing" && fresh.mode === "ai" && fresh.size === "9", "再来一局没有保留模式和棋盘大小");
}

async function testTouch(cdp) {
  console.log("→ 360×640 触摸落子");
  await setViewport(cdp, 360, 640, { mobile: true, touch: true, deviceScaleFactor: 2 });
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-size="9"]');
  await waitFor(cdp.evaluate, `document.querySelector(".weiqi-app")?.dataset.currentSize === "9"`, 5000);
  await clickSelector(cdp, '[data-difficulty="easy"]');
  await cdp.evaluate(`window.scrollTo(0, 0)`);
  await sleep(100);
  const point = await getBoardPoint(cdp, 4, 4);
  await touchTap(cdp, point);
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "触摸落子后电脑没有应手");
  const scroll = await cdp.evaluate(`({
    y: window.scrollY,
    width: document.documentElement.scrollWidth,
    innerWidth,
    stones: document.querySelectorAll(".weiqi-stone").length,
  })`);
  check(scroll.y === 0, "触摸落子不应带动页面滚动");
  check(scroll.width <= scroll.innerWidth + 1, "触摸模拟下出现横向溢出");
  check(scroll.stones === 2, "触摸落子后盘面棋子数量异常");
  await screenshot(cdp, "weiqi-touch-360x640.png");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}

async function testCancelSearch(cdp) {
  console.log("→ 引擎加载进度与取消思考");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*gnugo-core.wasm*", requestStage: "Request" }],
  });
  const boardTopBefore = await cdp.evaluate(
    `document.querySelector(".weiqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  await clickBoard(cdp, 9, 9);
  const thinking = await waitFor(
    cdp.evaluate,
    `document.querySelector(".weiqi-app")?.dataset.thinking === "true"`,
    5000,
  );
  const paused = await waitForPaused(cdp);
  check(Boolean(thinking), "点击后没有进入思考状态");
  check(Boolean(paused), "引擎 WASM 请求没有进入可取消的加载阶段");
  const boardTopThinking = await cdp.evaluate(
    `document.querySelector(".weiqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  check(
    Math.abs(boardTopThinking - boardTopBefore) <= 1,
    `思考/加载时棋盘发生位移：${boardTopBefore} → ${boardTopThinking}`,
  );
  const progress = await cdp.evaluate(`({
    stage: Boolean(document.querySelector(".weiqi-stage-progress")),
    sidebar: Boolean(document.querySelector(".weiqi-progress")),
    text: document.querySelector(".weiqi-thinking-head")?.textContent ?? "",
  })`);
  check(!progress.stage, "棋盘上方状态栏应已移除");
  check(progress.sidebar, "加载引擎时右侧没有显示进度条/进度文案");
  check(progress.text.includes("加载") || progress.text.includes("思考"), `思考提示异常：${progress.text}`);
  await clickSelector(cdp, '[data-action="cancel-ai"]');
  const cancelled = await waitFor(
    cdp.evaluate,
    `document.querySelector(".weiqi-app")?.dataset.aiPaused === "true" &&
     document.querySelector(".weiqi-app")?.dataset.thinking === "false"`,
    5000,
  );
  check(Boolean(cancelled), "取消思考后没有进入暂停状态");
  const boardTopCancelled = await cdp.evaluate(
    `document.querySelector(".weiqi-board")?.getBoundingClientRect().top ?? NaN`,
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
  const resumeStarted = Date.now();
  await clickSelector(cdp, '[data-action="resume-ai"]');
  check(Boolean(await waitForSettled(cdp, 2, 25000)), "让电脑继续后没有应手");
  const resumeElapsed = Date.now() - resumeStarted;
  check(resumeElapsed >= 790, `继续思考后电脑应手过早：${resumeElapsed}ms`);
  const boardTopSettled = await cdp.evaluate(
    `document.querySelector(".weiqi-board")?.getBoundingClientRect().top ?? NaN`,
  );
  check(
    Math.abs(boardTopSettled - boardTopBefore) <= 1,
    `恢复思考并应手后棋盘发生位移：${boardTopBefore} → ${boardTopSettled}`,
  );
  const resumed = await getState(cdp);
  check(resumed.engine === "ready" && resumed.source === "gnugo", `恢复后引擎状态异常：${resumed.engine}/${resumed.source}`);
}

async function testEngineFallback(cdp) {
  console.log("→ 引擎不可用时的降级");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*gnugo-core.wasm*", requestStage: "Request" }],
  });
  expectClientFailure = true;
  await clickBoard(cdp, 9, 9);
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
  check(state.source === "fallback" && state.engine === "simplified", `降级状态异常：${state.source}/${state.engine}`);
  await sleep(500);
  expectClientFailure = false;
  await cdp.send("Fetch.disable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
}

async function testKataGoHighDifficulty(cdp) {
  console.log("→ 高手 KataGo（首次加载、应手、悔棋后重载）");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await cdp
    .evaluate(`caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))`)
    .catch(() => {});
  await cdp.send("Network.clearBrowserCache");
  await clickSelector(cdp, '[data-difficulty="hard"]');
  await waitFor(
    cdp.evaluate,
    `document.querySelector(".weiqi-app")?.dataset.engineKind === "katago"`,
    3000,
  );
  check(
    await cdp.evaluate(`crossOriginIsolated === false`),
    "KataGo 测试页面意外处于跨源隔离环境",
  );
  const startedAt = Date.now();
  await clickBoard(cdp, 9, 9);
  const replied = await waitForSettled(cdp, 2, 60000);
  check(Boolean(replied), "高手 KataGo 没有在 60 秒内应手");
  console.log(`  高手首手（含模型/ORT 首次加载）: ${Date.now() - startedAt}ms`);
  let state = await getState(cdp);
  check(state.engineKind === "katago", `高手没有使用 KataGo：${state.engineKind}`);
  check(state.source === "katago", `高手应手来源不是 KataGo：${state.source}`);
  check(state.engine === "ready", `KataGo 未就绪：${state.engine}`);
  check(state.kataGoFallback === "false", `高手模式意外降级：${state.kataGoFallback}`);
  check(state.stones === 2, `KataGo 应手后棋子数量异常：${state.stones}`);
  await screenshot(cdp, "weiqi-katago-desktop.png");

  const empty = await findEmptyBoardPoint(cdp, [
    [0, 0],
    [0, 18],
    [18, 0],
    [18, 18],
    [15, 3],
    [3, 15],
  ]);
  check(Boolean(empty), "找不到空交叉点");
  if (empty) {
    const warmStarted = Date.now();
    await clickBoard(cdp, empty.row, empty.col);
    check(Boolean(await waitForSettled(cdp, 4, 30000)), "KataGo 第二手没有在 30 秒内应手");
    const warmElapsed = Date.now() - warmStarted;
    console.log(`  高手第二手（模型已加载）: ${warmElapsed}ms`);
    check(warmElapsed >= 790, `高手第二手过早：${warmElapsed}ms（应在人类落子后至少 800ms）`);
    state = await getState(cdp);
    check(state.source === "katago", "KataGo 第二手没有继续使用 KataGo");
    check(state.engineKind === "katago", "KataGo 第二手引擎类型异常");
  }

  // 悔棋（撤回 AI + 玩家两手）后再次落子：Worker 终止重建，模型应能从缓存重新加载。
  await clickSelector(cdp, '[data-action="undo"]');
  check(Boolean(await waitForMoves(cdp, 2, 5000)), "高手模式下悔棋失败");
  if (empty) {
    await clickBoard(cdp, empty.row, empty.col);
    check(Boolean(await waitForSettled(cdp, 4, 30000)), "悔棋后 KataGo 没有重新应手");
    state = await getState(cdp);
    check(state.source === "katago", "悔棋后没有重新使用 KataGo");
    check(state.engineKind === "katago", "悔棋后 KataGo 引擎类型异常");
    check(state.kataGoFallback === "false", "悔棋后 KataGo 不应降级");
  }
}

async function testKataGoFallback(cdp) {
  console.log("→ 高手 KataGo 失败时降级 GNU Go");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await cdp
    .evaluate(`caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))`)
    .catch(() => {});
  await cdp.send("Network.clearBrowserCache");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*katago_b10c128_int8.onnx*", requestStage: "Request" }],
  });
  await clickSelector(cdp, '[data-difficulty="hard"]');
  await waitFor(
    cdp.evaluate,
    `document.querySelector(".weiqi-app")?.dataset.engineKind === "katago"`,
    3000,
  );
  expectClientFailure = true;
  await clickBoard(cdp, 9, 9);
  const paused = await waitForPaused(cdp);
  check(Boolean(paused), "KataGo 降级测试没有拦截到模型请求");
  if (paused) {
    try {
      await cdp.send("Fetch.failRequest", { requestId: paused.requestId, errorReason: "Failed" });
    } catch {
      /* 忽略 */
    }
  }
  const replied = await waitForSettled(cdp, 2, 60000);
  check(Boolean(replied), "KataGo 失败后 GNU Go 没有应手");
  const state = await getState(cdp);
  check(state.engineKind === "gnugo", `KataGo 失败后没有降级 GNU Go：${state.engineKind}`);
  check(state.source === "gnugo", `降级后的应手来源不是 GNU Go：${state.source}`);
  check(state.kataGoFallback === "true", "没有记录 KataGo 降级标记");
  await sleep(500);
  expectClientFailure = false;
  await cdp.send("Fetch.disable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });
}

async function testAudioPersistence(cdp) {
  console.log("→ 音乐/音效开关持久化");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, APP_URL, ".weiqi-board");
  await clickSelector(cdp, '[data-audio="music"]');
  await clickSelector(cdp, '[data-audio="sfx"]');
  const off = await getState(cdp);
  check(off.musicPressed === "false" && off.sfxPressed === "false", "两个声音开关没有都关闭");
  const stored = await cdp.evaluate(`localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)})`);
  check(
    stored !== null && JSON.parse(stored).music === false && JSON.parse(stored).sfx === false,
    `声音设置没有写入本地存储：${stored}`,
  );
  await navigate(cdp, APP_URL, ".weiqi-board", { preserveStorage: true });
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
          const music = document.querySelector('audio[data-weiqi-music="true"]');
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
    await testLocalCaptureAndScoring(cdp);
    await testResignAndRematch(cdp);
    await testTouch(cdp);
    await testCancelSearch(cdp);
    await testEngineFallback(cdp);
    await testKataGoHighDifficulty(cdp);
    await testKataGoFallback(cdp);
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
      await fetch(`http://127.0.0.1:9222/json/close/${cdp.target.id}`);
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
    process.exit(1);
  }
  console.log("\n全部通过 ✓");
  console.log("  - 大厅入口、九个视口、设置弹窗");
  console.log("  - GNU Go / KataGo 应手、规则校验、悔棋、新局、认输、数目与结果");
  console.log("  - 引擎加载进度、取消/恢复、GNU Go 与 KataGo 失败降级");
  console.log("  - 提子/动画/计数、9/13/19 路、双人、触摸");
  console.log("  - 音乐/音效开关与跨刷新持久化");
  process.exit(0);
}

void main();
