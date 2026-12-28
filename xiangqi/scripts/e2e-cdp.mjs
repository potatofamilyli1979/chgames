#!/usr/bin/env node
/**
 * 浏览器冒烟测试：连接已开启远程调试（CDP）的 Chrome，验证：
 * - 从大厅点击「中国象棋」进入 /xiangqi/；
 * - 320×568、360×640、390×844、568×320、667×375、844×390、768×1024、1024×768、1280×800
 *   九个视口下棋盘、状态栏和操作按钮不横向溢出、不互相遮挡；
 * - 鼠标点击走子、拖拽走子、提示、悔棋和电脑应手；
 * - 无 console error、无 404。
 *
 * 用法：
 *   google-chrome --headless=new --remote-debugging-port=9222 \
 *     --user-data-dir=/tmp/chrome-xq --no-sandbox about:blank &
 *   cd xiangqi && pnpm build:web
 *   把 dist/ 放到一个静态根目录的 xiangqi/ 下（与 game_lobby 的 index.html、assets/ 同级），
 *   例如 python3 -m http.server 8090
 *   BASE_URL=http://127.0.0.1:8090/ node scripts/e2e-cdp.mjs
 *
 * 可选环境变量：
 *   CDP_URL=http://127.0.0.1:9222
 *   BASE_URL=http://127.0.0.1:8090/
 *   SCREENSHOT_DIR=/path/to/screenshots
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:8090/";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;

const APP_URL = new URL("xiangqi/", BASE_URL).href;

const VIEWPORTS = [
  { width: 320, height: 568, interact: null },
  { width: 360, height: 640, interact: null },
  { width: 390, height: 844, interact: "click" },
  { width: 568, height: 320, interact: "click" },
  { width: 667, height: 375, interact: null },
  { width: 844, height: 390, interact: null },
  { width: 768, height: 1024, interact: null },
  { width: 1024, height: 768, interact: "engine" },
  { width: 1280, height: 800, interact: "drag" },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
const consoleErrors = [];
const networkErrors = [];
let navCounter = 0;

function check(condition, message) {
  if (!condition) {
    failures.push(message);
    console.log(`  ✗ ${message}`);
  }
}

function recordConsoleError(text) {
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

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
      else resolve(message.result);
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
        networkErrors.push(`${response.status} ${response.url}`);
      }
    } else if (message.method === "Network.loadingFailed") {
      if (message.params.errorText !== "net::ERR_ABORTED") {
        networkErrors.push(
          `loadingFailed ${message.params.errorText} ${message.params.requestId}`,
        );
      }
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
  return { target, socket, send, evaluate };
}

async function waitFor(evaluate, expression, timeoutMs = 15000) {
  const started = Date.now();
  for (;;) {
    try {
      const value = await evaluate(expression);
      if (value) return value;
    } catch {
      /* 导航过程中 document 可能暂时不可用 */
    }
    if (Date.now() - started >= timeoutMs) return null;
    await sleep(100);
  }
}

async function navigate(cdp, url, selector) {
  const target = new URL(url);
  const token = `${Date.now()}-${(navCounter += 1)}`;
  target.searchParams.set("e2e", token);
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
  await cdp.evaluate(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`);
}

function diagnosticsExpression() {
  return `(() => {
    const visible = (element) => {
      if (!element) return false;
      const style = getComputedStyle(element);
      return element.getClientRects().length > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
    };
    const board = document.querySelector(".xq-board");
    const side = document.querySelector(".xq-side");
    const boardBox = rect(board);
    const sideBox = rect(side);
    return {
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      board: boardBox,
      boardAspect: boardBox ? boardBox.width / boardBox.height : null,
      side: sideBox,
      pieces: document.querySelectorAll(".xq-piece-text").length,
      statuses: [...document.querySelectorAll(".xq-status")].filter(visible).map(rect),
      boardStatusVisible: visible(document.querySelector(".xq-status-slot--board")),
      panelStatusVisible: visible(document.querySelector(".xq-status-slot--panel")),
      controls: [...document.querySelectorAll(".xq-action, .xq-seg button")]
        .filter(visible)
        .map((element) => ({
          text: element.textContent.trim(),
          ...rect(element),
          minHeight: getComputedStyle(element).minHeight,
        })),
      movesDisplay: getComputedStyle(document.querySelector(".xq-moves")).display,
      helpDisplay: getComputedStyle(document.querySelector(".xq-help")).display,
      touchAction: board ? getComputedStyle(board).touchAction : null,
      bodyOverflowX: getComputedStyle(document.body).overflowX,
    };
  })()`;
}

async function getSquareCenter(cdp, row, col) {
  return cdp.evaluate(`(() => {
    const svg = document.querySelector(".xq-board");
    const box = svg.getBoundingClientRect();
    return {
      x: box.left + ((50 + ${col} * 100) / 900) * box.width,
      y: box.top + ((50 + ${row} * 100) / 1000) * box.height,
    };
  })()`);
}

async function getSelectorCenter(cdp, selector) {
  return cdp.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    element.scrollIntoView({ block: "center", inline: "center" });
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
}

async function mouseClick(cdp, point) {
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: point.x,
    y: point.y,
  });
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

async function mouseDrag(cdp, from, to) {
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: from.x,
    y: from.y,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: from.x,
    y: from.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  for (let step = 1; step <= 4; step += 1) {
    const ratio = step / 4;
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: from.x + (to.x - from.x) * ratio,
      y: from.y + (to.y - from.y) * ratio,
      button: "left",
      buttons: 1,
    });
    await sleep(30);
  }
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: to.x,
    y: to.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await sleep(80);
}

async function touchTap(cdp, point) {
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: point.x, y: point.y, id: 1, radiusX: 2, radiusY: 2, force: 1 },
    ],
  });
  await sleep(45);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await sleep(160);
}

async function selectEasy(cdp) {
  const easy = await getSelectorCenter(
    cdp,
    '.xq-seg button[title="电脑难度：简单"]',
  );
  if (!easy) throw new Error("找不到“简单”难度按钮");
  await mouseClick(cdp, easy);
  const pressed = await waitFor(
    cdp.evaluate,
    `document.querySelector('.xq-seg button[title="电脑难度：简单"]')?.getAttribute("aria-pressed") === "true"`,
  );
  if (!pressed) throw new Error("“简单”难度未能选中");
}

async function resetScroll(cdp) {
  await cdp.evaluate(`window.scrollTo(0, 0)`);
  await sleep(80);
}

async function waitForTwoMoves(cdp) {
  return waitFor(
    cdp.evaluate,
    `[...document.querySelectorAll(".xq-move")].filter((element) => element.textContent.trim().length > 0).length >= 2`,
    15000,
  );
}

async function waitForPlies(cdp, count) {
  return waitFor(
    cdp.evaluate,
    `[...document.querySelectorAll(".xq-move")].filter((element) => element.textContent.trim().length > 0).length >= ${count}`,
    15000,
  );
}

async function runClickInteraction(cdp) {
  await selectEasy(cdp);
  await resetScroll(cdp);
  const from = await getSquareCenter(cdp, 7, 1); // 红炮二路
  const to = await getSquareCenter(cdp, 7, 4); // 炮二平五
  const hit = await cdp.evaluate(`(() => {
    const element = document.elementFromPoint(${from.x}, ${from.y});
    return element ? element.tagName + "." + (element.getAttribute("class") ?? "") : null;
  })()`);
  console.log(`  点击位置 (${Math.round(from.x)}, ${Math.round(from.y)}) -> ${hit}`);
  await mouseClick(cdp, from);
  const targets = await waitFor(
    cdp.evaluate,
    `document.querySelectorAll(".xq-target").length > 0`,
  );
  console.log(`  选中后可落点：${await cdp.evaluate(`document.querySelectorAll(".xq-target").length`)}`);
  check(Boolean(targets), "点击红炮后没有显示合法落点");
  await mouseClick(cdp, to);
  const aiReplied = await waitForTwoMoves(cdp);
  check(Boolean(aiReplied), "走子后电脑没有在 15 秒内应手");
  const status = await cdp.evaluate(`document.querySelector(".xq-status-text")?.textContent ?? ""`);
  check(status.includes("红方走棋"), `电脑应手后状态异常：${status}`);

  const hintButton = await getSelectorCenter(
    cdp,
    '.xq-action[title="显示一步推荐走法"]',
  );
  if (hintButton) {
    await mouseClick(cdp, hintButton);
    const hinted = await waitFor(
      cdp.evaluate,
      `document.querySelector(".xq-message--notice")?.textContent?.startsWith("提示") ?? false`,
      15000,
    );
    check(Boolean(hinted), "提示功能没有显示推荐走法");
  } else {
    check(false, "找不到提示按钮");
  }

  const undoButton = await getSelectorCenter(cdp, '.xq-action[title="撤销上一步"]');
  if (undoButton) {
    await mouseClick(cdp, undoButton);
    const undone = await waitFor(
      cdp.evaluate,
      `document.querySelectorAll(".xq-move-row").length === 0`,
      5000,
    );
    check(Boolean(undone), "悔棋没有回到开局");
  } else {
    check(false, "找不到悔棋按钮");
  }
}

async function runDragInteraction(cdp) {
  await selectEasy(cdp);
  await resetScroll(cdp);
  const from = await getSquareCenter(cdp, 9, 1); // 红马八路
  const to = await getSquareCenter(cdp, 7, 2); // 马八进七
  await mouseDrag(cdp, from, to);
  const aiReplied = await waitForTwoMoves(cdp);
  check(Boolean(aiReplied), "拖动走子后电脑没有在 15 秒内应手");
  const text = await cdp.evaluate(
    `[...document.querySelectorAll(".xq-move-row")].map((row) => row.textContent).join("|")`,
  );
  check(text.includes("马八进七"), `拖动后棋谱没有记录“马八进七”：${text}`);
}

async function runEngineInteraction(cdp) {
  const hardButton = await getSelectorCenter(cdp, '[data-difficulty="hard"]');
  if (!hardButton) throw new Error("找不到困难难度按钮");
  await mouseClick(cdp, hardButton);
  const hardPressed = await waitFor(
    cdp.evaluate,
    `document.querySelector('[data-difficulty="hard"]')?.getAttribute("aria-pressed") === "true"`,
  );
  if (!hardPressed) throw new Error("无法选择困难难度");
  await resetScroll(cdp);

  const from = await getSquareCenter(cdp, 7, 1);
  const to = await getSquareCenter(cdp, 7, 4);
  await mouseClick(cdp, from);
  await mouseClick(cdp, to);
  const aiReplied = await waitForTwoMoves(cdp);
  check(Boolean(aiReplied), "困难模式下电脑没有在 15 秒内应手");
  const source = await cdp.evaluate(
    `document.querySelector(".xq-app")?.getAttribute("data-ai-source") ?? null`,
  );
  check(
    source === "fairy-stockfish",
    `困难模式没有使用 Fairy-Stockfish（实际：${source}）`,
  );
  const badge = await cdp.evaluate(
    `document.querySelector(".xq-engine-badge")?.textContent ?? ""`,
  );
  check(badge.includes("Fairy-Stockfish"), `困难模式引擎标识异常：${badge}`);
  const status = await cdp.evaluate(`document.querySelector(".xq-status-text")?.textContent ?? ""`);
  check(status.includes("红方走棋"), `困难模式电脑应手后状态异常：${status}`);

  const hintButton = await getSelectorCenter(
    cdp,
    '.xq-action[title="显示一步推荐走法"]',
  );
  if (hintButton) {
    await mouseClick(cdp, hintButton);
    const hinted = await waitFor(
      cdp.evaluate,
      `document.querySelector(".xq-message--notice")?.textContent?.startsWith("提示") ?? false`,
      15000,
    );
    check(Boolean(hinted), "困难模式的提示没有显示推荐走法");
  }

  // 提示仍在/清除后立刻再走一步：提示与电脑搜索共用引擎，不能把电脑新搜索误取消。
  await resetScroll(cdp);
  await mouseClick(cdp, await getSquareCenter(cdp, 9, 1)); // 红马八路
  await mouseClick(cdp, await getSquareCenter(cdp, 7, 2)); // 马八进七
  const secondReply = await waitForPlies(cdp, 4);
  check(Boolean(secondReply), "用过提示后电脑没有在 15 秒内继续应手");
  const sourceAfterHint = await cdp.evaluate(
    `document.querySelector(".xq-app")?.getAttribute("data-ai-source") ?? null`,
  );
  check(
    sourceAfterHint === "fairy-stockfish",
    `用过提示后电脑没有继续使用 Fairy-Stockfish（实际：${sourceAfterHint}）`,
  );
  console.log("  困难引擎：Fairy-Stockfish 应手 + 提示 + 提示后再走一步");
}

async function runTouchInteraction(cdp) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 360,
    height: 640,
    deviceScaleFactor: 2,
    mobile: true,
    screenWidth: 360,
    screenHeight: 640,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  await navigate(cdp, APP_URL, ".xq-board");
  await cdp.evaluate(`document.querySelector('.xq-seg button[title="电脑难度：简单"]').click()`);
  const easyPressed = await waitFor(
    cdp.evaluate,
    `document.querySelector('.xq-seg button[title="电脑难度：简单"]')?.getAttribute("aria-pressed") === "true"`,
  );
  if (!easyPressed) throw new Error("触摸测试前无法选择简单难度");
  await resetScroll(cdp);

  const from = await getSquareCenter(cdp, 7, 1);
  const to = await getSquareCenter(cdp, 7, 4);
  await touchTap(cdp, from);
  const targets = await waitFor(
    cdp.evaluate,
    `document.querySelectorAll(".xq-target").length > 0`,
  );
  check(Boolean(targets), "触摸点击红炮后没有显示合法落点");
  await touchTap(cdp, to);
  const aiReplied = await waitForTwoMoves(cdp);
  check(Boolean(aiReplied), "触摸走子后电脑没有在 15 秒内应手");
  const status = await cdp.evaluate(`document.querySelector(".xq-status-text")?.textContent ?? ""`);
  check(status.includes("红方走棋"), `触摸走子后状态异常：${status}`);
  const scroll = await cdp.evaluate(`({ y: scrollY, width: document.documentElement.scrollWidth, innerWidth })`);
  check(scroll.y === 0, "触摸操作不应带动页面滚动");
  check(scroll.width <= scroll.innerWidth + 1, "触摸模拟下出现横向溢出");

  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  console.log("  触摸：炮八平五 + 电脑应手");
}

async function runLocalModeInteraction(cdp) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 768,
    height: 1024,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: 768,
    screenHeight: 1024,
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await navigate(cdp, APP_URL, ".xq-board");

  const localButton = await getSelectorCenter(cdp, '.xq-seg button[title="双人本地对弈"]');
  if (!localButton) throw new Error("找不到双人本地对弈按钮");
  await mouseClick(cdp, localButton);
  const localMode = await waitFor(
    cdp.evaluate,
    `document.querySelector('.xq-seg button[title="双人本地对弈"]')?.getAttribute("aria-pressed") === "true"`,
  );
  check(Boolean(localMode), "无法切换到双人本地对弈");
  check(
    await cdp.evaluate(`!document.querySelector('.xq-seg button[title="电脑难度：简单"]')`),
    "双人模式下不应显示电脑难度",
  );

  await resetScroll(cdp);
  await mouseClick(cdp, await getSquareCenter(cdp, 6, 4)); // 红兵五进一
  await mouseClick(cdp, await getSquareCenter(cdp, 5, 4));
  const redMoved = await waitFor(
    cdp.evaluate,
    `[...document.querySelectorAll(".xq-move")].filter((element) => element.textContent.trim().length > 0).length === 1`,
  );
  check(Boolean(redMoved), "双人模式下红方没有走子");
  let status = await cdp.evaluate(`document.querySelector(".xq-status-text")?.textContent ?? ""`);
  check(status.includes("黑方走棋"), `双人模式红方走子后应轮到黑方：${status}`);

  await mouseClick(cdp, await getSquareCenter(cdp, 3, 4)); // 黑卒5进1
  await mouseClick(cdp, await getSquareCenter(cdp, 4, 4));
  const blackMoved = await waitFor(
    cdp.evaluate,
    `[...document.querySelectorAll(".xq-move")].filter((element) => element.textContent.trim().length > 0).length === 2`,
  );
  check(Boolean(blackMoved), "双人模式下黑方没有走子");
  status = await cdp.evaluate(`document.querySelector(".xq-status-text")?.textContent ?? ""`);
  check(status.includes("红方走棋"), `双人模式黑方走子后应轮到红方：${status}`);
  const moves = await cdp.evaluate(
    `[...document.querySelectorAll(".xq-move-row")].map((row) => row.textContent).join("|")`,
  );
  check(moves.includes("兵五进一") && moves.includes("卒5进1"), `双人模式棋谱异常：${moves}`);

  const undoButton = await getSelectorCenter(cdp, '.xq-action[title="撤销上一步"]');
  if (undoButton) {
    await mouseClick(cdp, undoButton);
    const undone = await waitFor(
      cdp.evaluate,
      `[...document.querySelectorAll(".xq-move")].filter((element) => element.textContent.trim().length > 0).length === 1`,
    );
    check(Boolean(undone), "双人模式悔棋没有撤回黑方一步");
  }
  console.log("  本地双人：红兵、黑卒、悔棋");
}

async function main() {
  if (SCREENSHOT_DIR) await mkdir(SCREENSHOT_DIR, { recursive: true });
  const cdp = await connect();
  console.log(`已连接 Chrome：${CDP_URL}`);

  // 大厅入口：真实点击“中国象棋”卡片。
  await navigate(cdp, BASE_URL, "a.game-card[href='xiangqi/']");
  const lobbyCheck = await cdp.evaluate(`(() => {
    const link = document.querySelector("a.game-card[href='xiangqi/']");
    const mahjong = document.querySelector(".game-card.is-coming");
    return {
      linkText: link ? link.textContent : "",
      mahjongComing: mahjong ? mahjong.textContent.includes("敬请期待") : false,
    };
  })()`);
  check(lobbyCheck.linkText.includes("中国象棋") && lobbyCheck.linkText.includes("开始游戏"), "大厅里的中国象棋卡片文案不正确");
  check(lobbyCheck.mahjongComing, "麻将卡片应该保持“敬请期待”");
  const linkCenter = await cdp.evaluate(`(() => {
    const link = document.querySelector("a.game-card[href='xiangqi/']");
    const box = link.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
  await mouseClick(cdp, linkCenter);
  const entered = await waitFor(
    cdp.evaluate,
    `location.pathname === "/xiangqi/" && Boolean(document.querySelector(".xq-board"))`,
  );
  check(Boolean(entered), "从大厅点击中国象棋后没有进入 /xiangqi/");

  // 返回大厅：页内链接为 ../，在 /xiangqi/ 下应回到 /。
  const lobbyLink = await cdp.evaluate(`(() => {
    const link = document.querySelector(".xq-lobby-link");
    return link ? link.getAttribute("href") : null;
  })()`);
  check(lobbyLink === "../", "象棋页面的返回大厅链接不是 ../");

  for (const viewport of VIEWPORTS) {
    const label = `${viewport.width}×${viewport.height}`;
    console.log(`\n检查 ${label}`);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: viewport.width,
      screenHeight: viewport.height,
    });
    await navigate(cdp, APP_URL, ".xq-board");
    const info = await cdp.evaluate(diagnosticsExpression());

    const horizontal = viewport.width >= 900 ||
      (viewport.width > viewport.height && viewport.height <= 560 && viewport.width <= 1000);
    const phoneLandscape = viewport.height <= 560 && viewport.width <= 1000 &&
      viewport.width > viewport.height;

    check(info.board !== null, `${label}: 找不到棋盘`);
    check(info.board && info.board.width >= 180, `${label}: 棋盘太小（${info.board?.width}px）`);
    check(info.boardAspect > 0.88 && info.boardAspect < 0.92, `${label}: 棋盘宽高比异常（${info.boardAspect}）`);
    check(info.pieces === 32, `${label}: 棋子数量应为 32，实际 ${info.pieces}`);
    check(info.scrollWidth <= info.innerWidth + 1, `${label}: 页面横向溢出（${info.scrollWidth} > ${info.innerWidth}）`);
    check(info.statuses.length >= 1, `${label}: 状态栏不可见`);
    check(info.touchAction === "none", `${label}: 棋盘没有 touch-action:none`);
    check(info.controls.length >= 3, `${label}: 操作控件不足`);
    for (const control of info.controls) {
      check(control.width >= 30 && control.height >= 32, `${label}: 控件“${control.text}”触控尺寸过小（${control.width}×${control.height}）`);
      check(control.left >= -1 && control.right <= info.innerWidth + 1, `${label}: 控件“${control.text}”横向溢出`);
    }

    const board = info.board;
    const side = info.side;
    if (horizontal) {
      check(side.left >= board.right - 1, `${label}: 桌面/横屏应左右排列，但棋盘与面板重叠`);
    } else {
      check(side.top >= board.bottom - 1, `${label}: 竖屏应上下排列，但棋盘与面板重叠`);
    }
    check(
      !(board.left < side.right - 1 && board.right > side.left + 1 &&
        board.top < side.bottom - 1 && board.bottom > side.top + 1),
      `${label}: 棋盘与操作面板互相遮挡`,
    );
    check(info.boardStatusVisible === !phoneLandscape, `${label}: 棋盘状态栏/面板状态栏的显示逻辑不对`);
    check(info.panelStatusVisible === phoneLandscape, `${label}: 面板状态栏显示逻辑不对`);

    if (phoneLandscape) {
      check(info.movesDisplay === "none", `${label}: 横屏小屏应隐藏棋谱以免遮挡`);
    } else if (viewport.width <= 600) {
      check(info.movesDisplay === "none", `${label}: 手机竖屏应隐藏棋谱`);
    } else {
      check(info.movesDisplay !== "none", `${label}: 平板/桌面应显示棋谱`);
    }
    check(info.board.top >= -1 && info.board.bottom <= info.innerHeight + 1, `${label}: 棋盘超出可视高度`);
    check(info.statuses[0].top >= -1 && info.statuses[0].bottom <= info.innerHeight + 1, `${label}: 状态栏超出可视高度`);

    if (SCREENSHOT_DIR) {
      await resetScroll(cdp);
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(join(SCREENSHOT_DIR, `xiangqi-${viewport.width}x${viewport.height}.png`), Buffer.from(data, "base64"));
    }

    console.log(
      `  棋盘 ${Math.round(board.width)}×${Math.round(board.height)}，` +
      `面板 ${Math.round(side.width)}×${Math.round(side.height)}，` +
      `滚动高度 ${info.scrollHeight}，` +
      `${horizontal ? "左右" : "上下"}排列`,
    );

    if (viewport.interact === "click") {
      console.log(`  交互：点击走子 + 提示 + 悔棋`);
      await runClickInteraction(cdp);
    } else if (viewport.interact === "drag") {
      console.log(`  交互：拖拽走子`);
      await runDragInteraction(cdp);
    } else if (viewport.interact === "engine") {
      console.log(`  交互：困难模式强引擎`);
      await runEngineInteraction(cdp);
    }
  }

  // 用真实返回链接验证能从象棋回到大厅。
  await resetScroll(cdp);
  const back = await cdp.evaluate(`(() => {
    const link = document.querySelector(".xq-lobby-link");
    if (!link) return null;
    const box = link.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, href: link.getAttribute("href") };
  })()`);
  if (back) {
    await mouseClick(cdp, back);
    const returned = await waitFor(
      cdp.evaluate,
      `location.pathname === "/" && Boolean(document.querySelector(".game-card"))`,
      5000,
    );
    check(Boolean(returned), "从象棋页面点击大厅链接没有回到首页");
  } else {
    check(false, "找不到返回大厅链接");
  }

  // 手机触摸模拟：用真实 touchStart/touchEnd 验证棋盘落子。
  console.log("\n触摸测试 360×640");
  await runTouchInteraction(cdp);

  console.log("\n本地双人测试 768×1024");
  await runLocalModeInteraction(cdp);

  console.log("\n结果汇总");
  console.log(`- 视口检查：${VIEWPORTS.length} 个`);
  console.log(`- 页面错误：${consoleErrors.length}`);
  console.log(`- 网络错误：${networkErrors.length}`);
  if (consoleErrors.length > 0) {
    console.log("\nConsole errors:");
    for (const error of [...new Set(consoleErrors)]) console.log(`  ${error}`);
  }
  if (networkErrors.length > 0) {
    console.log("\nNetwork errors:");
    for (const error of [...new Set(networkErrors)]) console.log(`  ${error}`);
  }
  if (failures.length > 0) {
    console.log("\nFailures:");
    for (const failure of failures) console.log(`  - ${failure}`);
  }

  await cdp.socket.close();
  try {
    await fetch(`${CDP_URL}/json/close/${cdp.target.id}`);
  } catch {
    /* ignore */
  }

  if (failures.length > 0 || consoleErrors.length > 0 || networkErrors.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
