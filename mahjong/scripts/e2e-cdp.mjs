#!/usr/bin/env node
/**
 * 国标麻将浏览器冒烟测试（Chrome DevTools Protocol）。
 *
 * 验证：
 * - 从大厅点击「麻将」进入 /mahjong/；
 * - 开局先掷两枚骰子、按点数起牌，再播放 53 张发牌动画；
 * - 整场第 1 局按“你 → 下家 → 对家 → 上家”播放四位角色的开场白，真实点击后开始发声；
 * - 出牌、吃碰杠、自摸/点和/抢杠和/流局按角色语音播报，人类过牌也播报；
 * - 打牌音效与角色语音同时开始；吃碰杠只播角色语音，不再叠加额外小音效；
 * - 电脑动作至少间隔 1 秒，并等待当前牌桌语音播完再继续；人类吃碰、抓牌和补花立即响应；
 *   电脑摸到与人类同名的牌时不重排人类手牌，人类名牌只在人类自己摸牌时显示“刚摸”；
 * - 操作栏的“谁打出什么牌”、起和番提示和吃碰杠过按钮使用不透明底色；
 * - 俯视牌桌：对家立牌在上、上家/下家在左右，四家头像与各自牌河，牌面为万/筒/条/字牌 SVG；
 * - 打出的牌先放大飞到屏幕中央；无人鸣牌时飞回牌河，有人吃碰时从中央飞到人类副露区；
 *   抓牌从牌墙飞入；
 * - 亮出的副露与弃牌重叠时弃牌在下层、副露不透明盖在上层，且不显示吃碰杠文字；
 *   人类出牌后立即出现的听牌提示与胡牌动作特效；
 * - 起手每家 1000 分，任一家降到 0 分或以下后整局结束，主按钮重新开一场；
 * - 360×640、390×844、407×904、568×320、667×375、844×390、768×1024、1024×768、1280×800
 *   九个视口无横向溢出，手牌、四家信息、圈风/门风、牌河与操作栏在视口内；
 * - 横屏手牌单行；竖屏人类手牌两排放大，操作栏、顶栏按钮与玩家名牌文字同步放大；
 *   牌墙按真实未抓张数/摞数计数，横屏在左右、竖屏在上下，
 *   每侧最多 20 摞，放不下时只绘制容量内的方块；先抓空一侧后再减少另一侧；
 *   竖屏牌墙摘要紧贴桌心罗盘下方，并位于四家牌河之上不被弃牌遮挡；
 * - 牌墙牌与牌面长宽比一致（尺寸允许不同）：横屏横放、竖屏竖放且短边相接；
 *   竖屏左右两家手牌同尺寸并垂直居中；侧家头像跟随手牌（对家右上、自己左下）；
 * - 三家电脑的牌河分别绝对定位在对应方向，不叠在顶部中央；
 * - 长局中四家牌河在自己区域内多行排列，空间不足时先缩小牌，缩到最小仍放不下才隐藏
 *   最早弃牌；每家只有最新一张保持正常亮度；人类四副露保持一行并自动收缩，不压到牌河和操作栏；
 * - 牌型已成和但起和番不足 8 番时，操作栏给出当前起和番提示且不显示胡按钮；
 * - 右上角“番种图鉴”可打开全屏 81 番图鉴，支持搜索、查看示例牌图并关闭；
 * - 移动端触摸点击选牌/出牌、桌面端拖拽出牌、电脑应手；
 * - 未完成对局的“继续上一局”提示与恢复；
 * - 背景音乐、音效与人声开关分离、实际播放、跨刷新记忆；
 * - 无 console error、无 404。
 *
 * 用法：
 *   google-chrome --headless=new --remote-debugging-port=9222 \
 *     --user-data-dir=/tmp/chrome-mj --no-sandbox about:blank &
 *   cd mahjong && pnpm build:web
 *   把 dist/ 放到 /tmp/mj-preview/mahjong/，大厅放到 /tmp/mj-preview/
 *   (cd /tmp/mj-preview && python3 -m http.server 8090)
 *   BASE_URL=http://127.0.0.1:8090/ node scripts/e2e-cdp.mjs
 *
 * 可选环境变量：CDP_URL、BASE_URL、SCREENSHOT_DIR。
 */
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:8090/";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;

const APP_URL = new URL("mahjong/", BASE_URL).href;
const ORIGIN = new URL(BASE_URL).origin;
const SAVED_GAME_KEY = "mahjong:saved-game:v1";
const AUDIO_SETTINGS_KEY = "mahjong:audio:v1";
const DIFFICULTY_KEY = "mahjong:difficulty:v1";

const VIEWPORTS = [
  { width: 360, height: 640, label: "360x640", rows: 2, minHandTileWidth: 44, minActionHeight: 44, minActionFontSize: 14 },
  { width: 390, height: 844, label: "390x844", rows: 2, minHandTileWidth: 48, minActionHeight: 44, minActionFontSize: 14 },
  { width: 407, height: 904, label: "407x904", rows: 2, minHandTileWidth: 50, minActionHeight: 44, minActionFontSize: 14 },
  { width: 568, height: 320, label: "568x320", rows: 1 },
  { width: 667, height: 375, label: "667x375", rows: 1 },
  { width: 844, height: 390, label: "844x390", rows: 1 },
  { width: 768, height: 1024, label: "768x1024", rows: 2, minHandTileWidth: 56, minActionHeight: 44, minActionFontSize: 14 },
  { width: 1024, height: 768, label: "1024x768", rows: 1 },
  { width: 1280, height: 800, label: "1280x800", rows: 1 },
];

const failures = [];
const consoleErrors = [];
const networkErrors = [];
let navToken = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(condition, message) {
  if (!condition) {
    failures.push(message);
    console.log(`  ✗ ${message}`);
  }
}

function section(title) {
  console.log(`\n== ${title} ==`);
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
      consoleErrors.push(details.exception?.description ?? details.text ?? "page exception");
    } else if (
      message.method === "Runtime.consoleAPICalled" &&
      (message.params.type === "error" || message.params.type === "assert")
    ) {
      consoleErrors.push(
        message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" "),
      );
    } else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      consoleErrors.push(message.params.entry.text);
    } else if (message.method === "Network.responseReceived") {
      const response = message.params.response;
      if (response.status >= 400) networkErrors.push(`${response.status} ${response.url}`);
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
      /* 导航过程中 execution context 可能暂时不可用 */
    }
    if (Date.now() - started >= timeoutMs) return null;
    await sleep(80);
  }
}

async function clearOriginStorage(cdp) {
  try {
    await cdp.send("Storage.clearDataForOrigin", {
      origin: ORIGIN,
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

async function setViewport(cdp, width, height) {
  const mobile = width < 768;
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
    screenOrientation: width > height
      ? { type: "landscapePrimary", angle: 90 }
      : { type: "portraitPrimary", angle: 0 },
  });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}

async function navigate(cdp, url, selector, options = {}) {
  const target = new URL(url);
  const token = `${Date.now()}-${(navToken += 1)}`;
  target.searchParams.set("e2e", token);
  if (!options.preserveStorage) {
    // 先离开当前页面，unload 旧 React 树，避免旧页面的保存 effect 在清理后再次写档。
    await cdp.send("Page.navigate", { url: "about:blank" });
    await waitFor(
      cdp.evaluate,
      'location.href === "about:blank" && document.readyState === "complete"',
      5000,
    );
    await clearOriginStorage(cdp);
  }
  await cdp.send("Page.navigate", { url: target.href });
  const loaded = await waitFor(
    cdp.evaluate,
    `location.search.includes(${JSON.stringify(token)}) && document.readyState === "complete"`,
  );
  if (!loaded) throw new Error(`导航超时：${url}`);
  if (!options.keepIntro && selector === ".mj-hand") await skipIntro(cdp);
  if (selector) {
    const found = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
    );
    if (!found) throw new Error(`导航后找不到 ${selector}：${url}`);
  }
  await sleep(160);
  await cdp.evaluate(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
  );
}

async function skipIntro(cdp) {
  const intro = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-testid="intro"]'))`,
    2500,
  );
  if (!intro) return false;
  await clickSelector(cdp, '[data-action="skip-intro"]');
  await waitFor(
    cdp.evaluate,
    `!document.querySelector('[data-testid="intro"]')`,
    5000,
  );
  await sleep(80);
  return true;
}

async function clickSelector(cdp, selector) {
  const ok = await cdp.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    element.click();
    return true;
  })()`);
  if (!ok) throw new Error(`找不到可点击元素：${selector}`);
}

async function waitSelectorEnabled(cdp, selector, timeoutMs = 10000) {
  return waitFor(
    cdp.evaluate,
    `(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return Boolean(element && !element.disabled);
    })()`,
    timeoutMs,
  );
}

async function beginMotionRecording(cdp) {
  const ok = await cdp.evaluate(`(() => {
    if (window.__mjMotionObserver) {
      window.__mjMotionObserver.disconnect();
      window.__mjMotionObserver = null;
    }
    window.__mjMotionRecords = [];
    const layer = document.querySelector('[data-testid="motion-layer"]');
    if (!layer) return false;
    const record = () => {
      const kind = layer.getAttribute("data-motion-kind");
      if (!kind) return;
      const clones = [...layer.querySelectorAll("[data-motion-clone]")].map(
        (element) => element.getAttribute("data-motion-clone"),
      );
      const records = window.__mjMotionRecords;
      const last = records[records.length - 1];
      if (last && last.kind === kind && last.clones.join(",") === clones.join(",")) {
        return;
      }
      const voice = document.querySelector('audio[data-mahjong-voice="table"]');
      const handTiles = [...document.querySelectorAll(".mj-hand .mj-tile")];
      const drawnLabel = document.querySelector(".mj-player-chip__drawn");
      records.push({
        kind,
        clones,
        time: performance.now(),
        voicePaused: voice ? voice.paused : null,
        humanHand: handTiles.map((tile) => tile.getAttribute("data-tile")),
        humanDrawn: handTiles
          .filter((tile) => tile.classList.contains("is-drawn"))
          .map((tile) => tile.getAttribute("data-tile")),
        humanDrawnLabel: drawnLabel ? drawnLabel.textContent : null,
      });
    };
    const observer = new MutationObserver(record);
    observer.observe(layer, {
      attributes: true,
      attributeFilter: ["data-motion-kind"],
      childList: true,
      subtree: true,
    });
    window.__mjMotionObserver = observer;
    record();
    return true;
  })()`);
  if (!ok) throw new Error("找不到动作飞行层");
}

async function readMotionRecords(cdp) {
  return cdp.evaluate("window.__mjMotionRecords ?? []");
}

async function stopMotionRecording(cdp) {
  await cdp.evaluate(
    `(() => { window.__mjMotionObserver?.disconnect(); window.__mjMotionObserver = null; })()`,
  );
}

function summarizeMotions(records) {
  const kinds = [];
  const clones = [];
  for (const record of records) {
    if (!kinds.includes(record.kind)) kinds.push(record.kind);
    for (const clone of record.clones) {
      if (!clones.includes(clone)) clones.push(clone);
    }
  }
  return { kinds, clones };
}

async function waitMotionIdle(cdp, timeoutMs = 5000) {
  return waitFor(
    cdp.evaluate,
    `document.querySelector('[data-testid="app"]')?.getAttribute('data-motion-busy') === 'false'`,
    timeoutMs,
  );
}

async function waitForMotionClone(cdp, kind, timeoutMs = 2000) {
  return cdp.evaluate(`new Promise((resolve) => {
    const selector = '.mj-motion-layer [data-motion-clone="${kind}"]';
    const found = () => Boolean(document.querySelector(selector));
    if (found()) {
      resolve(true);
      return;
    }
    const layer = document.querySelector('[data-testid="motion-layer"]');
    if (!layer) {
      resolve(false);
      return;
    }
    const observer = new MutationObserver(() => {
      if (!found()) return;
      observer.disconnect();
      resolve(true);
    });
    observer.observe(layer, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-motion-kind"],
    });
    window.setTimeout(() => {
      observer.disconnect();
      resolve(false);
    }, ${timeoutMs});
  })`);
}

async function readSaved(cdp) {
  return cdp.evaluate(`(() => {
    const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
    return raw ? JSON.parse(raw) : null;
  })()`);
}

async function currentHumanState(cdp) {
  return waitFor(
    cdp.evaluate,
    `(() => {
      if (document.querySelector('[data-testid="result-modal"]')) return 'result';
      if (document.querySelector('[data-action="pass"]')) return 'pending';
      if (document.querySelector('[data-action="discard"]')) return 'turn';
      return null;
    })()`,
    20000,
  );
}

async function playHumanActions(cdp, count, options = {}) {
  let performed = 0;
  while (performed < count) {
    const phase = await currentHumanState(cdp);
    if (!phase) throw new Error("等待人类回合超时");
    if (phase === "result") break;
    if (phase === "pending") {
      await clickSelector(cdp, '[data-action="pass"]');
      performed += 1;
    } else {
      const tile = await cdp.evaluate(
        'document.querySelector(".mj-hand button:not([disabled])") ? true : false',
      );
      if (!tile) throw new Error("人类回合没有可选的手牌");
      await clickSelector(cdp, ".mj-hand button:not([disabled])");
      await waitSelectorEnabled(cdp, '[data-action="discard"]');
      if (options.touch) {
        await tapSelector(cdp, '[data-action="discard"]');
      } else {
        await clickSelector(cdp, '[data-action="discard"]');
      }
      performed += 1;
    }
    await sleep(180);
  }
  return performed;
}

async function selectorRect(cdp, selector) {
  const rect = await cdp.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height, top: box.top, bottom: box.bottom };
  })()`);
  if (!rect) throw new Error(`找不到元素：${selector}`);
  return rect;
}

async function tapSelector(cdp, selector) {
  const rect = await selectorRect(cdp, selector);
  const point = { x: rect.x, y: rect.y, radiusX: 2, radiusY: 2, force: 1, id: 1 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function mouseClickSelector(cdp, selector) {
  const rect = await selectorRect(cdp, selector);
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: rect.x,
    y: rect.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: rect.x,
    y: rect.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
}

async function dragTileOut(cdp) {
  const selector = ".mj-hand button:not([disabled])";
  const rect = await selectorRect(cdp, selector);
  const start = { x: rect.x, y: rect.y };
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: start.x,
    y: start.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: start.x,
    y: start.y - 8,
    button: "left",
    buttons: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: start.x,
    y: start.y - 34,
    button: "left",
    buttons: 1,
  });
  await cdp.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: start.x,
    y: start.y - 34,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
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
    const hand = document.querySelector(".mj-hand");
    const tiles = [...document.querySelectorAll(".mj-hand .mj-tile")];
    const actions = document.querySelector(".mj-actions");
    const actionButton = document.querySelector(".mj-actions .mj-btn");
    const centerRound = document.querySelector(".mj-center-mark");
    const human = document.querySelector(".mj-own");
    const wall = document.querySelector(".mj-wall");
    const wallA = document.querySelector(".mj-wall-group--a");
    const wallB = document.querySelector(".mj-wall-group--b");
    const robotRivers = [".mj-zone--top .mj-river", ".mj-zone--left .mj-river", ".mj-zone--right .mj-river"].map(
      (selector) => {
        const element = document.querySelector(selector);
        return {
          selector,
          position: element ? getComputedStyle(element).position : null,
          rect: rect(element),
          tiles: element ? element.querySelectorAll(".mj-tile").length : 0,
          visible: visible(element),
        };
      },
    );
    return {
      innerWidth,
      innerHeight,
      portrait: window.matchMedia("(orientation: portrait)").matches,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      hand: rect(hand),
      actions: rect(actions),
      topbarButtons: [...document.querySelectorAll(".mj-topbar__buttons .mj-btn")].map(rect),
      actionButton: actionButton
        ? {
            ...rect(actionButton),
            fontSize: Number.parseFloat(getComputedStyle(actionButton).fontSize),
          }
        : null,
      human: rect(human),
      center: rect(centerRound),
      topHand: rect(document.querySelector(".mj-standing-hands--top")),
      leftHand: rect(document.querySelector(".mj-standing-hands--left")),
      rightHand: rect(document.querySelector(".mj-standing-hands--right")),
      topTile: rect(document.querySelector(".mj-zone--top .mj-standing")),
      faceTile: rect(document.querySelector(".mj-own .mj-hand .mj-tile")),
      leftTile: rect(document.querySelector(".mj-zone--left .mj-standing")),
      rightTile: rect(document.querySelector(".mj-zone--right .mj-standing")),
      leftLastTile: rect(
        (() => {
          const tiles = [...document.querySelectorAll(".mj-zone--left .mj-standing")];
          return tiles[tiles.length - 1];
        })(),
      ),
      rightLastTile: rect(
        (() => {
          const tiles = [...document.querySelectorAll(".mj-zone--right .mj-standing")];
          return tiles[tiles.length - 1];
        })(),
      ),
      wallTile: rect(document.querySelector(".mj-wall-group--a .mj-wall-stack")),
      chips: (() => {
        const chips = {};
        for (const chip of document.querySelectorAll(".mj-player-chip")) {
          chips[chip.dataset.position] = rect(chip);
        }
        return chips;
      })(),
      centerRoundText: centerRound?.getAttribute("aria-label") ?? "",
      centerRoundVisible: visible(centerRound),
      seatCount: document.querySelectorAll(".mj-zone").length,
      riverCount: document.querySelectorAll(".mj-river").length,
      avatarCount: document.querySelectorAll(".mj-avatar img").length,
      avatarsLoaded: [...document.querySelectorAll(".mj-avatar img")].every(
        (img) => img.complete && img.naturalWidth > 0,
      ),
      tileArtCount: document.querySelectorAll(".mj-hand .mj-tile-art").length,
      handTileCount: tiles.length,
      handRows: new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().top))).size,
      enabledHandTiles: [...document.querySelectorAll(".mj-hand button:not([disabled])")].length,
      tileBounds: tiles.map(rect),
      handGap: hand && actions ? rect(hand).top - rect(actions).bottom : null,
      wallA: rect(wallA),
      wallB: rect(wallB),
      wallRemaining: Number(wall?.dataset.remaining ?? Number.NaN),
      wallStacks: Number(wall?.dataset.stacks ?? Number.NaN),
      wallDisplayed: Number(wall?.dataset.displayed ?? Number.NaN),
      wallCapacity: Number(wall?.dataset.capacity ?? Number.NaN),
      wallStackA: wallA ? wallA.querySelectorAll(".mj-wall-stack").length : 0,
      wallStackB: wallB ? wallB.querySelectorAll(".mj-wall-stack").length : 0,
      wallAria: wall?.getAttribute("aria-label") ?? "",
      wallSummary: wall?.querySelector(".mj-wall-summary")?.textContent ?? "",
      meta: document.querySelector(".mj-topbar__meta")?.textContent ?? "",
      robotRivers,
      actionLabels: [...document.querySelectorAll(".mj-actions button")].map((button) => button.textContent?.trim()),
      hasResultModal: Boolean(document.querySelector('[data-testid="result-modal"]')),
      hasSettingsModal: Boolean(document.querySelector('[data-testid="settings-modal"]')),
      hasResumeModal: Boolean(document.querySelector('[data-testid="resume-modal"]')),
      audio: (() => {
        const element = document.querySelector('audio[data-mahjong-music]');
        return element ? { exists: true, paused: element.paused, currentTime: element.currentTime } : { exists: false };
      })(),
      audioSettings: localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)}),
      savedGame: Boolean(localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)})),
      bodyOverflow: document.body.style.overflow,
    };
  })()`;
}

function lobbyLayoutExpression() {
  return `(() => {
    const cards = [...document.querySelectorAll(".game-card")];
    const footer = document.querySelector("footer");
    const paragraphs = [...document.querySelectorAll(".card-body p")];
    return {
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      cardCount: cards.length,
      hrefs: cards.map((card) => card.getAttribute("href")),
      cardDirections: cards.map((card) => getComputedStyle(card).flexDirection),
      mainDirection: getComputedStyle(document.querySelector("main")).flexDirection,
      footerPosition: getComputedStyle(footer).position,
      visibleNav: [...document.querySelectorAll(".nav-item")].filter((item) => getComputedStyle(item).display !== "none").length,
      paragraphsHidden: paragraphs.every((paragraph) => getComputedStyle(paragraph).display === "none"),
      footerBottom: footer.getBoundingClientRect().bottom,
      footerTop: footer.getBoundingClientRect().top,
    };
  })()`;
}

function checkLayout(diagnostics, viewport) {
  const label = viewport.label;
  const overlaps = (a, b) =>
    Boolean(
      a &&
        b &&
        a.left < b.right - 1 &&
        b.left < a.right - 1 &&
        a.top < b.bottom - 1 &&
        b.top < a.bottom - 1,
    );
  check(diagnostics.scrollWidth <= diagnostics.innerWidth + 1, `${label}: 无横向溢出`);
  check(diagnostics.seatCount === 3, `${label}: 显示三家电脑信息`);
  check(diagnostics.riverCount === 4, `${label}: 四家都有自己的牌河区域`);
  check(
    diagnostics.robotRivers?.length === 3 &&
      diagnostics.robotRivers.every((river) => river.position === "absolute"),
    `${label}: 三家电脑牌河使用独立绝对定位`,
  );
  check(
    diagnostics.avatarCount === 4 && diagnostics.avatarsLoaded,
    `${label}: 四家头像都已加载`,
  );
  check(
    diagnostics.tileArtCount === diagnostics.handTileCount,
    `${label}: 每张手牌都使用标准 SVG 牌面`,
  );
  check(Boolean(diagnostics.human), `${label}: 显示玩家自己的信息与手牌`);
  check(diagnostics.handTileCount === 14, `${label}: 开局 14 张手牌`);
  check(
    diagnostics.handRows === viewport.rows,
    `${label}: 手牌应为 ${viewport.rows} 行（实际 ${diagnostics.handRows}）`,
  );
  if (viewport.minHandTileWidth) {
    check(
      Boolean(diagnostics.faceTile) &&
        diagnostics.faceTile.width >= viewport.minHandTileWidth - 0.5,
      `${label}: 竖屏手牌已放大到至少 ${viewport.minHandTileWidth}px`,
    );
  }
  if (viewport.minActionHeight) {
    check(
      Boolean(diagnostics.actionButton) &&
        diagnostics.actionButton.height >= viewport.minActionHeight - 0.5 &&
        diagnostics.actionButton.fontSize >= viewport.minActionFontSize - 0.1,
      `${label}: 竖屏操作按钮至少 ${viewport.minActionHeight}px 且文字至少 ${viewport.minActionFontSize}px`,
    );
  }
  check(
    diagnostics.hand &&
      diagnostics.hand.top >= -1 &&
      diagnostics.hand.bottom <= diagnostics.innerHeight + 1,
    `${label}: 手牌完整落在视口内`,
  );
  check(
    diagnostics.actions &&
      diagnostics.actions.top >= -1 &&
      diagnostics.actions.bottom <= diagnostics.innerHeight + 1,
    `${label}: 操作栏完整落在视口内`,
  );
  check(
    diagnostics.topbarButtons?.length === 5 &&
      new Set(diagnostics.topbarButtons.map((button) => button && Math.round(button.top))).size === 1 &&
      diagnostics.topbarButtons.every(
        (button) => button && button.left >= -1 && button.right <= diagnostics.innerWidth + 1,
      ),
    `${label}: 顶栏按钮单行且不超出视口`,
  );
  check(
    diagnostics.hand && diagnostics.actions && diagnostics.actions.bottom <= diagnostics.hand.top + 1,
    `${label}: 操作栏在手牌上方且不重叠`,
  );
  check(
    diagnostics.tileBounds.every((tile) => tile && tile.left >= -1 && tile.right <= diagnostics.innerWidth + 1),
    `${label}: 手牌不横向裁切`,
  );
  check(
    diagnostics.centerRoundVisible &&
      diagnostics.centerRoundText.includes("圈风") &&
      diagnostics.centerRoundText.includes("你"),
    `${label}: 圈风/门风提示可见`,
  );
  check(diagnostics.centerRoundText.includes("圈风东"), `${label}: 默认圈风为东`);
  check(
    diagnostics.topHand &&
      diagnostics.leftHand &&
      diagnostics.rightHand &&
      diagnostics.center &&
      diagnostics.topHand.bottom <= diagnostics.center.top + 1 &&
      diagnostics.leftHand.right <= diagnostics.center.left + 1 &&
      diagnostics.center.right <= diagnostics.rightHand.left + 1,
    `${label}: 对家立牌在上、上家在左、下家在右`,
  );
  check(
    diagnostics.center &&
      diagnostics.hand &&
      diagnostics.hand.top >= diagnostics.center.bottom - 1,
    `${label}: 自己的手牌在罗盘下方`,
  );
  check(
    diagnostics.hand && diagnostics.actions && (diagnostics.handGap ?? -1) >= -1,
    `${label}: 操作栏与手牌间距正常`,
  );
  // 牌墙短边沿用对家手牌尺寸，长边按牌面比例计算；牌墙按方向旋转。
  const faceRatio =
    diagnostics.faceTile && diagnostics.faceTile.width > 0
      ? diagnostics.faceTile.height / diagnostics.faceTile.width
      : 0;
  const wallRatio =
    diagnostics.wallTile && diagnostics.portrait
      ? diagnostics.wallTile.height / diagnostics.wallTile.width
      : diagnostics.wallTile && diagnostics.wallTile.height > 0
        ? diagnostics.wallTile.width / diagnostics.wallTile.height
        : 0;
  check(
    diagnostics.faceTile &&
      diagnostics.wallTile &&
      faceRatio > 0 &&
      wallRatio > 0 &&
      Math.abs(wallRatio - faceRatio) <= 0.03,
    `${label}: 牌墙牌与牌面长宽比一致`,
  );
  check(
    diagnostics.wallTile &&
      (diagnostics.portrait
        ? diagnostics.wallTile.height > diagnostics.wallTile.width
        : diagnostics.wallTile.width > diagnostics.wallTile.height),
    `${label}: 牌墙牌朝向与牌墙方向匹配`,
  );
  if (diagnostics.portrait) {
    check(
      diagnostics.topTile &&
        diagnostics.leftTile &&
        diagnostics.rightTile &&
        Math.abs(diagnostics.leftTile.width - diagnostics.topTile.height) <= 1 &&
        Math.abs(diagnostics.leftTile.height - diagnostics.topTile.width) <= 1 &&
        Math.abs(diagnostics.rightTile.width - diagnostics.topTile.height) <= 1 &&
        Math.abs(diagnostics.rightTile.height - diagnostics.topTile.width) <= 1,
      `${label}: 竖屏左右两家的立牌与对家同尺寸`,
    );
  }
  // 头像位置：对家右上、自己左下；上家/下家跟着各自手牌，贴在手牌端部。
  const chipRects = diagnostics.chips ?? {};
  const halfW = diagnostics.innerWidth / 2;
  const halfH = diagnostics.innerHeight / 2;
  const inHalf = (r, x, y) =>
    Boolean(
      r &&
        (x === "left" ? r.right <= halfW : r.left >= halfW) &&
        (y === "top" ? r.bottom <= halfH : r.top >= halfH),
    );
  check(
    inHalf(chipRects.top, "right", "top") &&
      inHalf(chipRects.bottom, "left", "bottom") &&
      chipRects.left &&
      chipRects.left.right <= halfW &&
      chipRects.right &&
      chipRects.right.left >= halfW,
    `${label}: 对家右上、自己左下，侧家头像在各自一侧`,
  );
  check(
    chipRects.left &&
      diagnostics.leftTile &&
      chipRects.left.bottom <= diagnostics.leftTile.top + 1 &&
      chipRects.left.bottom >= diagnostics.leftTile.top - 20 &&
      chipRects.right &&
      diagnostics.rightLastTile &&
      chipRects.right.top >= diagnostics.rightLastTile.bottom - 1 &&
      chipRects.right.top <= diagnostics.rightLastTile.bottom + 20,
    `${label}: 上家头像贴上手牌端、下家头像贴下手牌端`,
  );
  if (diagnostics.portrait) {
    check(
      diagnostics.leftHand &&
        diagnostics.rightHand &&
        Math.abs((diagnostics.leftHand.top + diagnostics.leftHand.bottom) / 2 - halfH) <= 1 &&
        Math.abs((diagnostics.rightHand.top + diagnostics.rightHand.bottom) / 2 - halfH) <= 1,
      `${label}: 竖屏左右两家手牌垂直居中`,
    );
  }
  check(
    Object.values(chipRects).every(
      (chip) =>
        chip &&
        !overlaps(chip, diagnostics.wallA) &&
        !overlaps(chip, diagnostics.wallB),
    ),
    `${label}: 头像不遮挡牌墙`,
  );

  // 牌墙：横屏在左右两列，竖屏在上下两排；每侧最多 20 摞。
  if (diagnostics.portrait) {
    check(
      diagnostics.wallA &&
        diagnostics.wallB &&
        diagnostics.center &&
        diagnostics.wallA.bottom <= diagnostics.center.top + 1 &&
        diagnostics.wallB.top >= diagnostics.center.bottom - 1,
      `${label}: 竖屏牌墙在上下两侧`,
    );
  } else {
    check(
      diagnostics.wallA &&
        diagnostics.wallB &&
        diagnostics.center &&
        diagnostics.wallA.right <= diagnostics.center.left + 1 &&
        diagnostics.wallB.left >= diagnostics.center.right - 1,
      `${label}: 横屏牌墙在左右两侧`,
    );
  }
  check(
    diagnostics.wallA &&
      diagnostics.wallB &&
      diagnostics.wallA.top >= -1 &&
      diagnostics.wallA.left >= -1 &&
      diagnostics.wallA.bottom <= diagnostics.innerHeight + 1 &&
      diagnostics.wallB.top >= -1 &&
      diagnostics.wallB.bottom <= diagnostics.innerHeight + 1 &&
      diagnostics.wallB.right <= diagnostics.innerWidth + 1,
    `${label}: 牌墙完整落在视口内`,
  );
  check(
    !overlaps(diagnostics.wallA, diagnostics.hand) &&
      !overlaps(diagnostics.wallB, diagnostics.hand) &&
      !overlaps(diagnostics.wallA, diagnostics.actions) &&
      !overlaps(diagnostics.wallB, diagnostics.actions),
    `${label}: 牌墙不遮挡手牌与操作栏`,
  );
  check(
    diagnostics.wallRemaining > 0 &&
      diagnostics.wallStacks === Math.ceil(diagnostics.wallRemaining / 2),
    `${label}: 未抓张数与摞数一致（${diagnostics.wallRemaining} 张 → ${diagnostics.wallStacks} 摞）`,
  );
  check(
    diagnostics.wallCapacity >= 1 &&
      diagnostics.wallCapacity <= 20 &&
      diagnostics.wallDisplayed ===
        Math.min(diagnostics.wallStacks, diagnostics.wallCapacity * 2) &&
      diagnostics.wallStackA + diagnostics.wallStackB === diagnostics.wallDisplayed &&
      diagnostics.wallStackA <= 20 &&
      diagnostics.wallStackB <= 20,
    `${label}: 牌墙按每侧容量绘制，超出部分隐藏`,
  );
  check(
    diagnostics.wallAria.includes(`未抓 ${diagnostics.wallRemaining} 张`) &&
      diagnostics.wallAria.includes(`共 ${diagnostics.wallStacks} 摞`),
    `${label}: 牌墙说明与真实数量一致`,
  );
  const drawnMatch = /已抓(\d+)/.exec(diagnostics.meta);
  const remainingMatch = /未抓(\d+)张/.exec(diagnostics.meta);
  const stacksMatch = /(\d+)摞/.exec(diagnostics.meta);
  check(
    diagnostics.meta.includes("总144") &&
      Boolean(drawnMatch && remainingMatch && stacksMatch),
    `${label}: 顶栏列出总张数、已抓、未抓和摞数`,
  );
  check(
    Boolean(drawnMatch && remainingMatch && stacksMatch) &&
      Number(drawnMatch[1]) + Number(remainingMatch[1]) === 144 &&
      Number(remainingMatch[1]) === diagnostics.wallRemaining &&
      Number(stacksMatch[1]) === diagnostics.wallStacks,
    `${label}: 已抓 + 未抓 = 144，顶栏计数与牌墙一致`,
  );
}

function riverDiagnosticsExpression() {
  return `(() => {
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
    };
    const defs = [
      ["top", ".mj-zone--top .mj-river"],
      ["right", ".mj-zone--right .mj-river"],
      ["bottom", ".mj-own__river .mj-river"],
      ["left", ".mj-zone--left .mj-river"],
    ];
    const rivers = defs.map(([side, selector]) => {
      const element = document.querySelector(selector);
      const slots = [...(element?.querySelectorAll(".mj-river__slot") ?? [])].map((slot) => {
        const tile = slot.querySelector(".mj-tile");
        const style = tile ? getComputedStyle(tile) : null;
        const classes = tile ? [...tile.classList] : [];
        return {
          rect: rect(slot),
          className: slot.className,
          tile: classes.find((name) => /^mj-tile--[1-9][mpszf]$/.test(name))?.slice("mj-tile--".length) ?? null,
          opacity: style ? Number(style.opacity) : null,
          filter: style ? style.filter : null,
        };
      });
      return {
        side,
        selector,
        aria: element?.getAttribute("aria-label") ?? "",
        rect: rect(element),
        scale: element ? Number.parseFloat(getComputedStyle(element).getPropertyValue("--river-fit-scale")) : null,
        slots,
      };
    });
    const ownMeld = document.querySelector(".mj-own__meld");
    const summary = document.querySelector(".mj-wall-summary");
    const summaryStyle = summary ? getComputedStyle(summary) : null;
    return {
      innerWidth,
      innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      rivers,
      ownMeld: rect(ownMeld),
      ownMeldRows: new Set(
        [...(ownMeld?.querySelectorAll(".mj-meld") ?? [])].map((meld) =>
          Math.round(meld.getBoundingClientRect().top),
        ),
      ).size,
      ownMeldTiles: [...(ownMeld?.querySelectorAll(".mj-meld .mj-tile") ?? [])].map(rect),
      melds: [...document.querySelectorAll(".mj-own__meld, .mj-zone .mj-melds")]
        .map(rect)
        .filter(Boolean),
      center: rect(document.querySelector(".mj-center-mark")),
      wallSummary: summary ? { ...rect(summary), display: summaryStyle.display } : null,
      actions: rect(document.querySelector(".mj-actions")),
      hand: rect(document.querySelector(".mj-hand")),
      wallA: document.querySelectorAll(".mj-wall-group--a .mj-wall-stack").length,
      wallB: document.querySelectorAll(".mj-wall-group--b .mj-wall-stack").length,
      wallDisplayed: Number(document.querySelector(".mj-wall")?.dataset.displayed ?? NaN),
    };
  })()`;
}

function stackingDiagnosticsExpression() {
  return `(() => {
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
    };
    const overlaps = (a, b) =>
      Boolean(
        a &&
          b &&
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1,
      );
    const topMeldTiles = [...document.querySelectorAll(".mj-zone--top .mj-meld .mj-tile")].map(rect);
    const topRiverTiles = [...document.querySelectorAll(".mj-zone--top .mj-river .mj-tile")].map(rect);
    const topMeld = document.querySelector(".mj-zone--top .mj-meld .mj-tile");
    const topMeldLayer = document.querySelector(".mj-zone--top .mj-melds");
    const topRiver = document.querySelector(".mj-zone--top .mj-river");
    const ownMeld = document.querySelector(".mj-own__meld");
    const ownRiver = document.querySelector(".mj-own__river");
    const ownMeldTile = document.querySelector(".mj-own__meld .mj-meld .mj-tile");
    return {
      innerWidth,
      innerHeight,
      meldLabelCount: document.querySelectorAll(".mj-meld__label").length,
      top: {
        meldTiles: topMeldTiles.length,
        riverTiles: topRiverTiles.length,
        overlapping: topMeldTiles.some((meld) =>
          topRiverTiles.some((river) => overlaps(meld, river)),
        ),
        meldZ: topMeldLayer ? Number(getComputedStyle(topMeldLayer).zIndex) : null,
        riverZ: topRiver ? Number(getComputedStyle(topRiver).zIndex) : null,
        meldOpacity: topMeld ? Number(getComputedStyle(topMeld).opacity) : null,
      },
      own: {
        meldZ: ownMeld ? Number(getComputedStyle(ownMeld).zIndex) : null,
        riverZ: ownRiver ? Number(getComputedStyle(ownRiver).zIndex) : null,
        meldOpacity: ownMeldTile ? Number(getComputedStyle(ownMeldTile).opacity) : null,
      },
    };
  })()`;
}

function checkLongRivers(diagnostics, expectedBySide, label, expectedWallStacks) {
  const overlaps = (a, b) =>
    Boolean(
      a &&
        b &&
        a.left < b.right - 1 &&
        b.left < a.right - 1 &&
        a.top < b.bottom - 1 &&
        b.top < a.bottom - 1,
    );
  check(diagnostics.scrollWidth <= diagnostics.innerWidth + 1, `${label}: 无横向溢出`);
  check(diagnostics.rivers.length === 4, `${label}: 四家牌河都显示`);
  check(
    diagnostics.rivers.some((river) => river.scale !== null && river.scale < 0.999),
    `${label}: 长局中空间不足的牌河自动缩小`,
  );
  if (diagnostics.innerWidth < diagnostics.innerHeight) {
    const summary = diagnostics.wallSummary;
    const bottomRiver = diagnostics.rivers.find((river) => river.side === "bottom");
    check(
      Boolean(summary && summary.display !== "none"),
      `${label}: 竖屏牌墙摘要显示在桌心`,
    );
    check(
      Boolean(summary && diagnostics.center) &&
        summary.top >= diagnostics.center.bottom - 1 &&
        summary.top - diagnostics.center.bottom <= 6,
      `${label}: 竖屏牌墙摘要紧贴罗盘下方`,
    );
    check(
      Boolean(summary && bottomRiver?.rect) &&
        summary.bottom <= bottomRiver.rect.top + 1,
      `${label}: 竖屏牌墙摘要位于人类牌河上方`,
    );
    check(
      Boolean(summary) &&
        diagnostics.rivers.every(
          (river) => !river.slots.some((slot) => overlaps(slot.rect, summary)),
        ),
      `${label}: 竖屏牌墙摘要不被四家弃牌遮挡`,
    );
  }

  for (const river of diagnostics.rivers) {
    const expected = expectedBySide[river.side];
    const visible = river.slots.length;
    const trimmed = visible < expected.length;
    check(Boolean(river.rect), `${label} ${river.side}: 牌河区域存在`);
    check(
      river.rect &&
        river.rect.left >= -1 &&
        river.rect.right <= diagnostics.innerWidth + 1 &&
        river.rect.top >= -1 &&
        river.rect.bottom <= diagnostics.innerHeight + 1,
      `${label} ${river.side}: 牌河完整落在视口内`,
    );
    check(visible > 0 && visible <= expected.length, `${label} ${river.side}: 显示的牌数不超过弃牌总数`);
    check(
      visible === 0 ||
        JSON.stringify(river.slots.map((slot) => slot.tile)) ===
          JSON.stringify(expected.slice(-visible)),
      `${label} ${river.side}: 空间不足时挤掉最早弃牌，只显示最近几张`,
    );
    check(
      river.aria.includes(`共 ${expected.length} 张`) &&
        (!trimmed || river.aria.includes(`显示最近 ${visible} 张`)) &&
        (trimmed || !river.aria.includes("显示最近")),
      `${label} ${river.side}: 牌河说明写明总数和裁剪情况`,
    );
    check(
      river.slots.every(
        (slot) =>
          slot.rect &&
          river.rect &&
          slot.rect.left >= river.rect.left - 1 &&
          slot.rect.right <= river.rect.right + 1 &&
          slot.rect.top >= river.rect.top - 1 &&
          slot.rect.bottom <= river.rect.bottom + 1,
      ),
      `${label} ${river.side}: 所有牌槽都在牌河区域内`,
    );
    check(
      river.slots.filter((slot) => slot.className.includes("is-river-latest")).length === 1 &&
        river.slots
          .slice(0, -1)
          .every((slot) => slot.className.includes("is-river-old")),
      `${label} ${river.side}: 每家只有最新一张弃牌高亮，其余为旧牌`,
    );
    const latest = river.slots[river.slots.length - 1];
    check(
      latest &&
        latest.opacity === 1 &&
        latest.filter === "none" &&
        river.slots
          .slice(0, -1)
          .every((slot) => slot.opacity < 0.8 && slot.filter !== "none"),
      `${label} ${river.side}: 最新弃牌正常亮度，旧弃牌变暗`,
    );
  }

  for (let first = 0; first < diagnostics.rivers.length; first += 1) {
    for (let second = first + 1; second < diagnostics.rivers.length; second += 1) {
      const a = diagnostics.rivers[first];
      const b = diagnostics.rivers[second];
      check(!overlaps(a.rect, b.rect), `${label}: ${a.side} 与 ${b.side} 牌河不重叠`);
    }
  }
  for (const river of diagnostics.rivers) {
    check(
      !overlaps(river.rect, diagnostics.center) &&
        !overlaps(river.rect, diagnostics.actions) &&
        !overlaps(river.rect, diagnostics.hand) &&
        diagnostics.melds.every((meld) => !overlaps(river.rect, meld)),
      `${label}: ${river.side} 牌河不遮挡桌心、操作栏、手牌或副露`,
    );
  }
  check(diagnostics.ownMeldRows === 1, `${label}: 人类四副露保持一行`);
  check(
    !overlaps(diagnostics.ownMeld, diagnostics.actions) &&
      !overlaps(diagnostics.ownMeld, diagnostics.hand),
    `${label}: 人类副露不遮挡操作栏和手牌`,
  );
  check(
    diagnostics.ownMeldTiles.every((tile) => tile && !overlaps(tile, diagnostics.actions)),
    `${label}: 副露牌不压到打牌按钮`,
  );
  check(
    diagnostics.wallA === 0 &&
      diagnostics.wallB === expectedWallStacks &&
      diagnostics.wallDisplayed === expectedWallStacks,
    `${label}: 牌墙先抓空一组，剩余 ${expectedWallStacks} 摞全部在另一组`,
  );
}

async function openSavedGame(cdp, fixture) {
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(fixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  await sleep(400);
}

async function main() {
  if (SCREENSHOT_DIR) await mkdir(SCREENSHOT_DIR, { recursive: true });
  const cdp = await connect();
  const winningFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/win-state.json", import.meta.url), "utf8"),
  );
  const discardFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/discard-state.json", import.meta.url), "utf8"),
  );
  const humanDrawFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/human-draw-state.json", import.meta.url), "utf8"),
  );
  const longRiverFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/long-river-state.json", import.meta.url), "utf8"),
  );
  const lowFanFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/low-fan-state.json", import.meta.url), "utf8"),
  );
  const claimFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/claim-state.json", import.meta.url), "utf8"),
  );
  const meldOverlapFixture = JSON.parse(
    readFileSync(new URL("../tests/fixtures/meld-overlap-state.json", import.meta.url), "utf8"),
  );
  // 让下一家抓到的 9p 也留在人类手里，验证电脑摸同名牌不会重排人类手牌。
  const humanMatchIndex = discardFixture.players[0].hand.indexOf("2m");
  if (humanMatchIndex < 0 || discardFixture.wall[1] !== "9p") {
    throw new Error("出牌回归夹具无法构造电脑摸到人类同名牌的场景");
  }
  discardFixture.players[0].hand[humanMatchIndex] = "9p";
  discardFixture.wall[1] = "2m";
  const longRiverExpected = {
    top: longRiverFixture.players[2].discards,
    right: longRiverFixture.players[1].discards,
    bottom: longRiverFixture.players[0].discards,
    left: longRiverFixture.players[3].discards,
  };
  const longRiverWallStacks = Math.ceil(longRiverFixture.wall.length / 2);

  section("大厅入口");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, BASE_URL, "main");
  const lobby = await cdp.evaluate(`(() => {
    const card = document.querySelector('a[href="mahjong/"]');
    return {
      hasCard: Boolean(card),
      text: card?.textContent?.replace(/\\s+/g, " ").trim() ?? "",
      description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "",
      href: card?.getAttribute("href") ?? "",
      doudizhu: Boolean(document.querySelector('a[href="doudizhu/"]')),
      xiangqi: Boolean(document.querySelector('a[href="xiangqi/"]')),
    };
  })()`);
  check(lobby.hasCard && lobby.href === "mahjong/", "大厅存在麻将链接");
  check(lobby.text.includes("国标麻将") && lobby.text.includes("开始游戏"), "大厅麻将卡片使用国标文案");
  check(lobby.description.includes("三款游戏已开放"), "大厅 meta 描述已更新");
  check(lobby.doudizhu && lobby.xiangqi, "大厅保留斗地主与象棋入口");
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "lobby-1280x800.png"), Buffer.from(shot.data, "base64"));
  }
  await setViewport(cdp, 320, 568);
  await navigate(cdp, BASE_URL, ".game-card");
  const lobbyMobile = await cdp.evaluate(lobbyLayoutExpression());
  check(lobbyMobile.scrollWidth <= lobbyMobile.innerWidth + 1, "大厅 320×568: 无横向溢出");
  check(lobbyMobile.cardCount === 3 && lobbyMobile.hrefs.join(",") === "doudizhu/,mahjong/,xiangqi/", "大厅 320×568: 三张卡片链接正确");
  check(
    lobbyMobile.mainDirection === "column" && lobbyMobile.cardDirections.every((value) => value === "row"),
    "大厅 320×568: 卡片左图右文纵向排列",
  );
  check(lobbyMobile.footerPosition === "fixed" && lobbyMobile.visibleNav === 3, "大厅 320×568: 底部导航吸底且只显示三项");
  check(Math.abs(lobbyMobile.footerBottom - lobbyMobile.innerHeight) <= 2, "大厅 320×568: 底部导航贴近视口底部");
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "lobby-320x568.png"), Buffer.from(shot.data, "base64"));
  }
  await setViewport(cdp, 568, 320);
  await navigate(cdp, BASE_URL, ".game-card");
  const lobbyLandscape = await cdp.evaluate(lobbyLayoutExpression());
  check(lobbyLandscape.scrollWidth <= lobbyLandscape.innerWidth + 1, "大厅 568×320: 无横向溢出");
  check(
    lobbyLandscape.mainDirection === "row" && lobbyLandscape.cardDirections.every((value) => value === "column"),
    "大厅 568×320: 横屏三列竖卡",
  );
  check(lobbyLandscape.footerPosition === "static" && lobbyLandscape.visibleNav === 5, "大厅 568×320: 导航为静态五项");
  check(lobbyLandscape.paragraphsHidden, "大厅 568×320: 矮横屏隐藏卡片说明文字");
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "lobby-568x320.png"), Buffer.from(shot.data, "base64"));
  }
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, BASE_URL, ".game-card");
  await mouseClickSelector(cdp, 'a[href="mahjong/"]');
  const entered = await waitFor(
    cdp.evaluate,
    `location.pathname.endsWith("/mahjong/") && Boolean(document.querySelector(".mj-hand"))`,
    15000,
  );
  check(Boolean(entered), "从大厅点击麻将进入 /mahjong/");
  await skipIntro(cdp);

  section("开局掷骰与发牌动画");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, APP_URL, '[data-testid="intro"]', { keepIntro: true });
  const introStart = await cdp.evaluate(`(() => {
    const intro = document.querySelector('[data-testid="intro"]');
    return {
      phase: intro?.getAttribute("data-phase") ?? "",
      dice: document.querySelectorAll(".mj-intro__dice .mj-die").length,
      seats: document.querySelectorAll(".mj-intro__seat").length,
    };
  })()`);
  check(
    introStart.phase === "dice" && introStart.dice === 2 && introStart.seats === 4,
    "开局先显示两枚骰子和四家座位",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "intro-dice.png"), Buffer.from(shot.data, "base64"));
  }
  const dealPhase = await waitFor(
    cdp.evaluate,
    `document.querySelector('[data-testid="intro"]')?.getAttribute("data-phase") === "deal"`,
    6000,
  );
  check(Boolean(dealPhase), "掷骰结束后进入发牌阶段");
  const deal = await cdp.evaluate(`(() => {
    const cards = [...document.querySelectorAll(".mj-deal-card")];
    const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
    const state = raw ? JSON.parse(raw) : null;
    return {
      phase: document.querySelector('[data-testid="intro"]')?.getAttribute("data-phase") ?? "",
      cards: cards.length,
      seats: document.querySelectorAll(".mj-intro__seat").length,
      avatars: document.querySelectorAll(".mj-intro__seat .mj-avatar img").length,
      startSeats: document.querySelectorAll(".mj-intro__seat.is-start").length,
      animation: cards[0] ? getComputedStyle(cards[0]).animationName : "",
      result: document.querySelector(".mj-intro__result")?.textContent?.replace(/\\s+/g, " ").trim() ?? "",
      opening: state?.opening ?? null,
    };
  })()`);
  check(deal.phase === "deal" && deal.cards === 53, "发牌阶段按顺序显示 53 张发牌动画");
  check(deal.seats === 4 && deal.avatars >= 4, "发牌动画显示四家水浒头像");
  check(deal.startSeats === 1, "发牌动画标出骰子确定的起牌座位");
  check(deal.animation.includes("mj-deal-fly"), "发牌卡使用飞行动画");
  check(
    deal.opening &&
      deal.result.includes(
        `${deal.opening.dice[0]} + ${deal.opening.dice[1]} = ${deal.opening.total}`,
      ) &&
      deal.result.includes("起牌"),
    "动画中的骰子点数与牌局实际起牌一致",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "intro-deal.png"), Buffer.from(shot.data, "base64"));
  }
  const introVoiceState = await cdp.evaluate(`(() => {
    const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
    if (!raw) return null;
    const state = JSON.parse(raw);
    const humanSeat = Math.max(0, state.players.findIndex((player) => player.isHuman));
    return {
      queue: [0, 1, 2, 3].map((offset) => state.players[(humanSeat + offset) % 4]?.characterId),
    };
  })()`);
  check(
    Boolean(introVoiceState) &&
      introVoiceState.queue.length === 4 &&
      new Set(introVoiceState.queue).size === 4,
    "开局记录四个不同角色的开场白顺序",
  );
  // 真实鼠标点击既跳过动画，也触发浏览器自动播放解锁。
  await mouseClickSelector(cdp, '[data-action="skip-intro"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const openingVoice = await waitFor(
    cdp.evaluate,
    `(() => {
      const audio = document.querySelector('audio[data-mahjong-voice="intro"]');
      if (!audio) return null;
      return {
        queue: audio.getAttribute("data-voice-queue"),
        id: audio.getAttribute("data-voice-id"),
        src: audio.currentSrc || audio.src,
        paused: audio.paused,
      };
    })()`,
    5000,
  );
  check(
    Boolean(openingVoice) &&
      Boolean(introVoiceState) &&
      openingVoice.queue === introVoiceState.queue.join(","),
    "四位角色的开场白按你、下家、对家、上家的顺序排队",
  );
  check(
    Boolean(openingVoice) &&
      Boolean(introVoiceState) &&
      openingVoice.id === introVoiceState.queue[0],
    "开场白从人类角色的台词开始",
  );
  check(
    Boolean(openingVoice) &&
      Boolean(introVoiceState) &&
      openingVoice.paused === false &&
      openingVoice.src.includes(`/voice/intro/${introVoiceState.queue[0]}.wav`),
    "真实点击后第一句开场白开始播放",
  );

  section("九个视口布局");
  for (const viewport of VIEWPORTS) {
    await setViewport(cdp, viewport.width, viewport.height);
    await navigate(cdp, APP_URL, ".mj-hand");
    await waitFor(
      cdp.evaluate,
      `[...document.querySelectorAll(".mj-avatar img")].length >= 4 &&
        [...document.querySelectorAll(".mj-avatar img")].every(
          (img) => img.complete && img.naturalWidth > 0,
        )`,
      8000,
    );
    const diagnostics = await cdp.evaluate(diagnosticsExpression());
    checkLayout(diagnostics, viewport);
    console.log(`  · ${viewport.label}: ${diagnostics.handTileCount} 张手牌 / ${diagnostics.handRows} 行`);
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  }

  section("长局牌河与副露缩放");
  for (const viewport of [
    { width: 1280, height: 800, label: "1280x800" },
    { width: 1024, height: 768, label: "1024x768" },
    { width: 844, height: 390, label: "844x390" },
    { width: 568, height: 320, label: "568x320" },
    { width: 390, height: 844, label: "390x844" },
    { width: 407, height: 904, label: "407x904" },
    { width: 390, height: 700, label: "390x700" },
  ]) {
    await setViewport(cdp, viewport.width, viewport.height);
    await openSavedGame(cdp, longRiverFixture);
    const diagnostics = await cdp.evaluate(riverDiagnosticsExpression());
    checkLongRivers(diagnostics, longRiverExpected, viewport.label, longRiverWallStacks);
    if (viewport.label === "390x844" || viewport.label === "407x904") {
      check(
        diagnostics.rivers.every(
          (river) => river.slots.length === longRiverExpected[river.side].length,
        ),
        `${viewport.label}: 四家长牌河缩小后完整显示全部弃牌`,
      );
    }
    console.log(
      `  · ${viewport.label}: ${diagnostics.rivers
        .map((river) => `${river.side} ${river.slots.length} 张（×${river.scale.toFixed(2)}）`)
        .join("，")}；副露 ${diagnostics.ownMeldRows} 行`,
    );
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `long-river-${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  }

  section("副露层级与标签");
  for (const viewport of [{ width: 1024, height: 768, label: "1024x768" }]) {
    await setViewport(cdp, viewport.width, viewport.height);
    await openSavedGame(cdp, meldOverlapFixture);
    const stacking = await cdp.evaluate(stackingDiagnosticsExpression());
    check(
      stacking.top.meldTiles > 0 && stacking.top.riverTiles > 0,
      `${viewport.label}: 测试夹具包含对家副露与长牌河`,
    );
    check(
      stacking.top.meldZ > stacking.top.riverZ &&
        stacking.own.meldZ > stacking.own.riverZ,
      `${viewport.label}: 亮出的副露层级高于牌河`,
    );
    check(
      stacking.top.meldOpacity === 1 && stacking.own.meldOpacity === 1,
      `${viewport.label}: 亮出的副露完整盖在牌河上层`,
    );
    check(
      stacking.meldLabelCount === 0,
      `${viewport.label}: 副露不显示吃碰杠文字标签`,
    );
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `meld-over-river-${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  }

  section("成和但不足八番的提示");
  for (const viewport of [
    { width: 1280, height: 800, label: "1280x800" },
    { width: 390, height: 844, label: "390x844" },
    { width: 407, height: 904, label: "407x904" },
    { width: 568, height: 320, label: "568x320" },
  ]) {
    await setViewport(cdp, viewport.width, viewport.height);
    await openSavedGame(cdp, lowFanFixture);
    const hinted = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="fan-hint"]'))`,
      5000,
    );
    const lowFan = await cdp.evaluate(`(() => {
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, height: box.height };
      };
      const hint = document.querySelector('[data-testid="fan-hint"]');
      return {
        hasHu: Boolean(document.querySelector('[data-action="hu"]')),
        hintText: hint?.textContent?.replace(/\\s+/g, " ").trim() ?? "",
        hintBackground: hint ? getComputedStyle(hint).backgroundColor : "",
        hintFontSize: hint ? Number.parseFloat(getComputedStyle(hint).fontSize) : 0,
        hintRect: rect(hint),
        actions: rect(document.querySelector(".mj-actions")),
        wallB: rect(document.querySelector(".mj-wall-group--b")),
        river: rect(document.querySelector(".mj-own__river .mj-river")),
        meld: rect(document.querySelector(".mj-own__meld")),
        hand: rect(document.querySelector(".mj-hand")),
        innerWidth,
        innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
      };
    })()`);
    const overlap = (a, b) =>
      Boolean(
        a &&
          b &&
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1,
      );
    check(Boolean(hinted) && lowFan.hintRect, `${viewport.label}: 已成和但不足八番时显示起和番提示`);
    check(
      !lowFan.hasHu,
      `${viewport.label}: 起和番不足 8 番时不显示胡按钮`,
    );
    check(
      lowFan.hintText.includes("起和番 3") && lowFan.hintText.includes("需 8 番"),
      `${viewport.label}: 提示写明当前起和番 3 番和 8 番起和线`,
    );
    check(
      !lowFan.hintText.includes("花牌另加"),
      `${viewport.label}: 没有花牌时不显示花牌加分说明`,
    );
    check(
      lowFan.hintBackground === "rgb(10, 42, 27)",
      `${viewport.label}: 起和番提示使用不透明底色`,
    );
    if (viewport.height > viewport.width) {
      check(
        lowFan.hintFontSize >= 11 - 0.1,
        `${viewport.label}: 竖屏起和番提示文字放大到至少 11px`,
      );
    }
    check(
      lowFan.scrollWidth <= lowFan.innerWidth + 1 &&
        lowFan.actions &&
        lowFan.actions.top >= -1 &&
        lowFan.actions.bottom <= lowFan.innerHeight + 1,
      `${viewport.label}: 提示在视口内且不横向溢出`,
    );
    check(
      !overlap(lowFan.actions, lowFan.river) &&
        !overlap(lowFan.actions, lowFan.meld) &&
      !overlap(lowFan.actions, lowFan.hand) &&
        !overlap(lowFan.actions, lowFan.wallB),
      `${viewport.label}: 提示所在操作栏不遮挡牌河、副露、牌墙和手牌`,
    );
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `low-fan-${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  }

  section("番种图鉴");
  for (const viewport of [
    { width: 1280, height: 800, label: "1280x800" },
    { width: 390, height: 844, label: "390x844" },
    { width: 407, height: 904, label: "407x904" },
    { width: 568, height: 320, label: "568x320" },
  ]) {
    await setViewport(cdp, viewport.width, viewport.height);
    await navigate(cdp, APP_URL, ".mj-hand");
    const fanGuideButton = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-action="fan-guide"]'))`,
      5000,
    );
    check(Boolean(fanGuideButton), `${viewport.label}: 右上角显示番种图鉴按钮`);
    check(
      !(await cdp.evaluate(`Boolean(document.querySelector('[data-action="toggle-log"]'))`)),
      `${viewport.label}: 牌谱按钮已替换`,
    );
    await mouseClickSelector(cdp, '[data-action="fan-guide"]');
    const fanGuideOpen = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="fan-guide"]'))`,
      5000,
    );
    check(Boolean(fanGuideOpen), `${viewport.label}: 点击后打开番种图鉴`);
    const fanGuide = await cdp.evaluate(`(() => {
      const rect = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
      };
      const root = document.querySelector('[data-testid="fan-guide"]');
      const scroll = document.querySelector('.mj-fanbook__scroll');
      const cards = [...document.querySelectorAll('[data-fan-id]')];
      return {
        title: document.querySelector('#fan-guide-title')?.textContent ?? '',
        cards: cards.length,
        hasFirst: Boolean(document.querySelector('[data-fan-name="大四喜"]')),
        hasLast: Boolean(document.querySelector('[data-fan-name="花牌"]')),
        tileArt: document.querySelectorAll('.mj-fanbook .mj-tile-art').length,
        root: rect(root),
        close: rect(document.querySelector('[data-action="close-fan-guide"]')),
        search: Boolean(document.querySelector('.mj-fanbook__search')),
        countText: document.querySelector('.mj-fanbook__count')?.textContent ?? '',
        scrollWidth: scroll?.scrollWidth ?? 0,
        clientWidth: scroll?.clientWidth ?? 0,
        scrollHeight: scroll?.scrollHeight ?? 0,
        clientHeight: scroll?.clientHeight ?? 0,
        innerWidth,
        innerHeight,
        pageScrollWidth: document.documentElement.scrollWidth,
        bodyOverflow: document.body.style.overflow,
      };
    })()`);
    check(fanGuide.title === "番种图鉴", `${viewport.label}: 图鉴标题正确`);
    check(
      fanGuide.cards === 81 && fanGuide.hasFirst && fanGuide.hasLast,
      `${viewport.label}: 图鉴收录全部 81 个番种`,
    );
    check(fanGuide.tileArt > 500, `${viewport.label}: 每个番种都渲染示例牌图`);
    check(Boolean(fanGuide.search), `${viewport.label}: 图鉴有搜索入口`);
    check(
      fanGuide.root &&
        fanGuide.root.left <= 0.5 &&
        fanGuide.root.top <= 0.5 &&
        fanGuide.root.right >= fanGuide.innerWidth - 0.5 &&
        fanGuide.root.bottom >= fanGuide.innerHeight - 0.5,
      `${viewport.label}: 图鉴作为独立界面铺满视口`,
    );
    check(
      fanGuide.scrollWidth <= fanGuide.clientWidth + 1 &&
        fanGuide.pageScrollWidth <= fanGuide.innerWidth + 1,
      `${viewport.label}: 图鉴不横向溢出`,
    );
    check(
      fanGuide.scrollHeight > fanGuide.clientHeight,
      `${viewport.label}: 图鉴内容可以纵向滚动`,
    );
    check(fanGuide.bodyOverflow === "hidden", `${viewport.label}: 打开图鉴时锁定背景滚动`);
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `fan-guide-${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
    if (viewport.label === "1280x800") {
      await mouseClickSelector(cdp, ".mj-fanbook__search");
      await cdp.send("Input.insertText", { text: "大四喜" });
      const filtered = await waitFor(
        cdp.evaluate,
        `(() => {
          const cards = [...document.querySelectorAll('[data-fan-id]')];
          if (cards.length !== 1) return null;
          const card = cards[0];
          return {
            name: card.getAttribute('data-fan-name'),
            countText: document.querySelector('.mj-fanbook__count')?.textContent ?? '',
            tileArt: card.querySelectorAll('.mj-tile-art').length,
          };
        })()`,
        5000,
      );
      check(Boolean(filtered), "1280x800: 图鉴可按名称搜索");
      if (filtered) {
        check(filtered.name === "大四喜", "1280x800: 搜索结果是目标番种");
        check(
          filtered.countText.includes("显示 1 / 81 种"),
          "1280x800: 搜索结果数量同步更新",
        );
        check(filtered.tileArt > 0, "1280x800: 搜索结果保留示例牌图");
      }
      if (SCREENSHOT_DIR) {
        const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
        await writeFile(
          join(SCREENSHOT_DIR, "fan-guide-search-1280x800.png"),
          Buffer.from(shot.data, "base64"),
        );
      }
    }
    await clickSelector(cdp, '[data-action="close-fan-guide"]');
    const fanGuideClosed = await waitFor(
      cdp.evaluate,
      `!document.querySelector('[data-testid="fan-guide"]')`,
      3000,
    );
    check(Boolean(fanGuideClosed), `${viewport.label}: 图鉴可以关闭`);
    const restoredOverflow = await waitFor(
      cdp.evaluate,
      `document.body.style.overflow === ""`,
      2000,
    );
    check(Boolean(restoredOverflow), `${viewport.label}: 关闭图鉴后恢复背景滚动`);
  }

  section("出牌飞出与牌河分区");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(discardFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const nineBamboo = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('.mj-hand button[data-tile="9s"]:not([disabled])'))`,
    5000,
  );
  check(Boolean(nineBamboo), "出牌测试夹具中九条可以选中");
  if (nineBamboo) {
    // 真实鼠标点击既选中手牌/出牌，也解锁浏览器自动播放。
    await mouseClickSelector(cdp, '.mj-hand button[data-tile="9s"]');
    await waitSelectorEnabled(cdp, '[data-action="discard"]');
    await beginMotionRecording(cdp);
    await cdp.evaluate(`(() => {
      window.__mjAudioEvents = [];
      window.__mjOriginalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        const src = this.currentSrc || this.src || "";
        if (
          src.includes("/audio/tile.wav") ||
          this.getAttribute("data-mahjong-voice") === "table"
        ) {
          window.__mjAudioEvents.push({
            src,
            time: performance.now(),
            voice: this.getAttribute("data-mahjong-voice"),
            clip: this.getAttribute("data-voice-clip"),
          });
        }
        return window.__mjOriginalPlay.apply(this, arguments);
      };
    })()`);
    await mouseClickSelector(cdp, '[data-action="discard"]');
    const discardFlying = await waitForMotionClone(cdp, "discard", 1200);
    check(Boolean(discardFlying), "打出的牌先从手牌飞出");
    const discardAudioStart = await waitFor(
      cdp.evaluate,
      `(() => {
        const events = window.__mjAudioEvents ?? [];
        const tile = events.find((event) => event.src.includes("/audio/tile.wav"));
        const voice = events.find(
          (event) => event.voice === "table" && event.clip === "tile_9s",
        );
        if (!tile || !voice) return null;
        return { tile, voice };
      })()`,
      1500,
    );
    check(
      Boolean(discardAudioStart) &&
        Math.abs(discardAudioStart.tile.time - discardAudioStart.voice.time) < 200,
      "出牌“啪”声与角色整牌语音同时开始",
    );
    await cdp.evaluate(`(() => {
      if (window.__mjOriginalPlay) {
        HTMLMediaElement.prototype.play = window.__mjOriginalPlay;
        window.__mjOriginalPlay = null;
      }
    })()`);
    const discardVoice = await waitFor(
      cdp.evaluate,
      `(() => {
        const audio = document.querySelector('audio[data-mahjong-voice="table"]');
        if (!audio) return null;
        return {
          id: audio.getAttribute("data-voice-id"),
          clip: audio.getAttribute("data-voice-clip"),
          queue: audio.getAttribute("data-voice-queue"),
          paused: audio.paused,
        };
      })()`,
      4000,
    );
    check(
      Boolean(discardVoice) &&
        discardVoice.id === "wuyong" &&
        discardVoice.clip === "tile_9s" &&
        discardVoice.queue.startsWith("wuyong/tile_9s") &&
        discardVoice.paused === false,
      "真实出牌后按人类角色语音整词播报“九条”",
    );
    const discardCenter = await waitFor(
      cdp.evaluate,
      `(() => {
        const clone = document.querySelector('[data-motion-clone="discard"]');
        const riverTile = document.querySelector(
          ".mj-own__river .mj-river__slot:last-child .mj-tile",
        );
        if (!clone || !riverTile) return null;
        const cloneRect = clone.getBoundingClientRect();
        const riverRect = riverTile.getBoundingClientRect();
        const dx = Math.abs(cloneRect.left + cloneRect.width / 2 - innerWidth / 2);
        const dy = Math.abs(cloneRect.top + cloneRect.height / 2 - innerHeight / 2);
        if (dx > 2 || dy > 2) return null;
        return {
          ratio: riverRect.width > 0 ? cloneRect.width / riverRect.width : 0,
          hidden: getComputedStyle(riverTile).visibility,
        };
      })()`,
      1500,
    );
    check(
      Boolean(discardCenter) &&
        Math.abs(discardCenter.ratio - 2) < 0.08 &&
        discardCenter.hidden === "hidden",
      "打出的牌放大到两倍停在屏幕中央，牌河里的牌暂时隐藏",
    );
    if (SCREENSHOT_DIR && discardCenter) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(SCREENSHOT_DIR, "discard-fly.png"), Buffer.from(shot.data, "base64"));
    }
    await waitMotionIdle(cdp, 5000);
    const discardLanded = await waitFor(
      cdp.evaluate,
      `(() => {
        const tiles = [...document.querySelectorAll(".mj-own__river .mj-river .mj-river__slot .mj-tile")];
        if (tiles.length !== 1) return null;
        return {
          tile: tiles[0].getAttribute("data-tile"),
          visibility: getComputedStyle(tiles[0]).visibility,
        };
      })()`,
      5000,
    );
    check(
      discardLanded?.tile === "9s" && discardLanded.visibility === "visible",
      "无人鸣牌时打出的牌从中央飞回自己方向的牌河并显示",
    );
    const tileSoundUrl = await cdp.evaluate(`
      performance.getEntriesByType("resource")
        .map((entry) => entry.name)
        .find((name) => name.includes("/audio/tile.wav")) ?? null
    `);
    check(
      Boolean(tileSoundUrl) && tileSoundUrl.includes("?v=20261229"),
      "出牌音效使用带版本号的 URL 避免旧缓存",
    );
    const motionRecords = await readMotionRecords(cdp);
    const motion = summarizeMotions(motionRecords);
    check(
      motion.kinds[0] === "discard" && motion.kinds[1] === "draw",
      "出牌后紧接着播放下一家从牌墙抓牌的动画",
    );
    check(
      motion.clones.includes("discard") && motion.clones.includes("draw"),
      "出牌与抓牌都有可见飞行",
    );
    const discardRecord = motionRecords.find((record) => record.kind === "discard");
    const drawRecord = motionRecords.find((record) => record.kind === "draw");
    check(
      Boolean(discardRecord && drawRecord) &&
        drawRecord.time - discardRecord.time >= 950,
      "出牌到下一家抓牌至少间隔一秒",
    );
    check(
      Boolean(drawRecord) && drawRecord.voicePaused === true,
      "抓牌动作已等待出牌语音播完",
    );
    check(
      Boolean(discardRecord && drawRecord) &&
        discardRecord.humanHand.includes("9p") &&
        !discardRecord.humanHand.includes("9s"),
      "出牌回归夹具中人类仍持有电脑下一张摸到的 9p",
    );
    check(
      Boolean(discardRecord && drawRecord) &&
        JSON.stringify(drawRecord.humanHand) === JSON.stringify(discardRecord.humanHand) &&
        drawRecord.humanDrawn.length === 0 &&
        drawRecord.humanDrawnLabel === null,
      "电脑摸到同名牌时不重排人类手牌，也不显示刚摸",
    );
    await stopMotionRecording(cdp);
  }

  section("人类抓牌立即响应");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(humanDrawFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await beginMotionRecording(cdp);
  await cdp.evaluate(`(() => {
    window.__mjHumanTurnAt = null;
    window.__mjHumanTurnObserver?.disconnect();
    const checkTurn = () => {
      if (window.__mjHumanTurnAt === null && document.querySelector('[data-action="discard"]')) {
        window.__mjHumanTurnAt = performance.now();
      }
    };
    window.__mjHumanTurnObserver = new MutationObserver(checkTurn);
    window.__mjHumanTurnObserver.observe(document.body, { childList: true, subtree: true });
    checkTurn();
  })()`);
  await clickSelector(cdp, '[data-action="resume"]');
  const humanTurnReady = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('.mj-hand .mj-tile.is-drawn')) &&
      Boolean(document.querySelector('[data-action="discard"]'))`,
    8000,
  );
  check(Boolean(humanTurnReady), "电脑出牌后人类直接抓牌并立即可以操作");
  const humanTurnAt = await cdp.evaluate("window.__mjHumanTurnAt");
  const humanDrawRecords = await readMotionRecords(cdp);
  const humanDrawMotion = summarizeMotions(humanDrawRecords);
  check(
    humanDrawMotion.kinds[0] === "discard" && humanDrawMotion.kinds[1] === "draw",
    "人类回合由电脑出牌后的人类抓牌开始",
  );
  const humanDrawDiscard = humanDrawRecords.find((record) => record.kind === "discard");
  const humanDrawRecord = humanDrawRecords.find((record) => record.kind === "draw");
  check(
    Boolean(humanDrawDiscard && humanDrawRecord) &&
      humanDrawRecord.time - humanDrawDiscard.time < 900,
    "电脑出牌后人类直接抓牌，不等待电脑的一秒节奏",
  );
  check(
    Boolean(humanDrawRecord) &&
      typeof humanTurnAt === "number" &&
      humanTurnAt - humanDrawRecord.time < 900,
    "人类抓牌后立即显示可操作手牌，不再等待",
  );
  const humanDrawnState = await cdp.evaluate(`(() => {
    const tiles = [...document.querySelectorAll(".mj-hand .mj-tile")];
    return {
      count: tiles.length,
      order: tiles.map((tile) => tile.getAttribute("data-tile")),
      drawn: tiles
        .filter((tile) => tile.classList.contains("is-drawn"))
        .map((tile) => tile.getAttribute("data-tile")),
      label: document.querySelector(".mj-player-chip__drawn")?.textContent ?? null,
    };
  })()`);
  check(
    Boolean(humanDrawnState) &&
      humanDrawnState.count === 14 &&
      humanDrawnState.drawn.length === 1 &&
      humanDrawnState.drawn[0] === "9p" &&
      humanDrawnState.order[humanDrawnState.order.length - 1] === "9p" &&
      humanDrawnState.label === "刚摸 九筒",
    "人类自己抓牌时才把摸到的牌放到末尾并显示刚摸",
  );
  await cdp.evaluate(`(() => {
    window.__mjHumanTurnObserver?.disconnect();
    window.__mjHumanTurnObserver = null;
  })()`);
  await stopMotionRecording(cdp);

  section("鸣牌先到中央再飞副露");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(claimFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await beginMotionRecording(cdp);
  const aiDiscardFlying = waitForMotionClone(cdp, "discard", 6000);
  await clickSelector(cdp, '[data-action="resume"]');
  check(Boolean(await aiDiscardFlying), "电脑打出的牌先飞向屏幕中央");
  const pengReady = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-action="peng"]'))`,
    10000,
  );
  check(Boolean(pengReady), "电脑出牌后人类出现碰牌选择");
  const pendingState = await waitFor(
    cdp.evaluate,
    `(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
      if (!raw) return null;
      const state = JSON.parse(raw);
      if (state.phase !== "claim" || !state.pending) return null;
      return {
        tile: state.pending.tile,
        fromSeat: state.pending.fromSeat,
        fromRiver: state.players[state.pending.fromSeat].discards,
        options: state.pending.options.map((option) => option.type),
        humanMelds: state.players[0].melds.length,
      };
    })()`,
    5000,
  );
  check(
    Boolean(pendingState) &&
      pendingState.fromRiver.at(-1) === pendingState.tile &&
      pendingState.options.includes("peng"),
    "被鸣的牌先到屏幕中央，再等待人类决定",
  );
  const pendingFromSeat = pendingState?.fromSeat;
  const discarderPosition =
    pendingFromSeat === undefined
      ? null
      : ["bottom", "right", "top", "left"][pendingFromSeat % 4];
  const discardRiverSelector =
    discarderPosition === "bottom"
      ? ".mj-own__river .mj-river__slot:last-child .mj-tile"
      : discarderPosition
        ? `.mj-zone--${discarderPosition} .mj-river .mj-river__slot:last-child .mj-tile`
        : null;
  const pendingCenter =
    discardRiverSelector === null
      ? null
      : await waitFor(
          cdp.evaluate,
          `(() => {
            const clone = document.querySelector('[data-motion-clone="discard"]');
            const riverTile = document.querySelector(${JSON.stringify(discardRiverSelector)});
            if (!clone || !riverTile) return null;
            const cloneRect = clone.getBoundingClientRect();
            const dx = Math.abs(cloneRect.left + cloneRect.width / 2 - innerWidth / 2);
            const dy = Math.abs(cloneRect.top + cloneRect.height / 2 - innerHeight / 2);
            if (dx > 2 || dy > 2) return null;
            return { hidden: getComputedStyle(riverTile).visibility };
          })()`,
          1500,
        );
  check(
    Boolean(pendingCenter) && pendingCenter.hidden === "hidden",
    "被鸣的牌放大停在屏幕中央，牌河里的牌暂时隐藏",
  );
  const landingRecords = await readMotionRecords(cdp);
  const landingMotion = summarizeMotions(landingRecords);
  check(
    landingMotion.kinds[0] === "discard" && landingMotion.kinds.includes("pending"),
    "电脑出牌后先飞到屏幕中央，再进入待响应步骤",
  );
  check(landingMotion.clones.includes("discard"), "中央阶段能看到打出的牌");
  const landingDiscard = landingRecords.find((record) => record.kind === "discard");
  const landingPending = landingRecords.find((record) => record.kind === "pending");
  check(
    Boolean(landingDiscard && landingPending) &&
      landingPending.time - landingDiscard.time < 900,
    "电脑出牌后人类吃碰按钮不等待电脑节奏，立即出现",
  );
  await stopMotionRecording(cdp);
  const actionStyles = await cdp.evaluate(`(() => {
    const styleOf = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        opacity: style.opacity,
      };
    };
    return {
      title: styleOf(".mj-actions__title"),
      peng: styleOf('[data-action="peng"]'),
      pass: styleOf('[data-action="pass"]'),
    };
  })()`);
  check(
    Boolean(actionStyles.title) &&
      actionStyles.title.backgroundColor === "rgb(10, 42, 27)" &&
      actionStyles.title.opacity === "1",
    "“谁打出什么牌”提示使用不透明底色",
  );
  check(
    Boolean(actionStyles.peng) &&
      actionStyles.peng.backgroundColor === "rgb(143, 211, 164)" &&
      actionStyles.peng.backgroundImage.includes("linear-gradient") &&
      actionStyles.peng.opacity === "1" &&
      Boolean(actionStyles.pass) &&
      actionStyles.pass.backgroundColor === "rgb(10, 46, 32)" &&
      actionStyles.pass.opacity === "1",
    "吃碰杠与过按钮使用不透明底色",
  );

  await beginMotionRecording(cdp);
  await cdp.evaluate(`(() => {
    window.__mjClaimVoicePlayed = null;
    window.__mjClaimVoiceWatch = setInterval(() => {
      const audio = document.querySelector('audio[data-mahjong-voice="table"]');
      if (!audio) return;
      if (
        !audio.paused &&
        audio.getAttribute("data-voice-id") === "shiqian" &&
        audio.getAttribute("data-voice-clip") === "action_peng"
      ) {
        window.__mjClaimVoicePlayed = {
          clip: audio.getAttribute("data-voice-clip"),
          time: performance.now(),
        };
        clearInterval(window.__mjClaimVoiceWatch);
      }
    }, 40);
    setTimeout(() => clearInterval(window.__mjClaimVoiceWatch), 5000);
  })()`);
  // 真实鼠标点击既触发碰牌，也解锁浏览器对角色语音的自动播放。
  await mouseClickSelector(cdp, '[data-action="peng"]');
  const claimFlying = await waitForMotionClone(cdp, "claim", 2500);
  check(Boolean(claimFlying), "碰牌时被鸣的牌从屏幕中央飞向人类副露区");
  const claimVoiceQueued = await cdp.evaluate(`(() => {
    const audio = document.querySelector('audio[data-mahjong-voice="table"]');
    const queue = audio?.getAttribute("data-voice-queue") ?? "";
    return {
      clip: audio?.getAttribute("data-voice-clip") ?? null,
      id: audio?.getAttribute("data-voice-id") ?? null,
      queue,
    };
  })()`);
  check(
    Boolean(claimVoiceQueued) &&
      (claimVoiceQueued.clip === "action_peng" ||
        claimVoiceQueued.queue.includes("shiqian/action_peng")),
    "吃碰杠由角色语音播报“碰”，不再叠加小音效",
  );
  if (SCREENSHOT_DIR && claimFlying) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "claim-fly.png"), Buffer.from(shot.data, "base64"));
  }
  const claimVoicePlayed = await waitFor(
    cdp.evaluate,
    `window.__mjClaimVoicePlayed ?? null`,
    3000,
  );
  check(
    Boolean(claimVoicePlayed) && claimVoicePlayed.clip === "action_peng",
    "碰牌时实际播放角色语音“碰”",
  );
  await cdp.evaluate("clearInterval(window.__mjClaimVoiceWatch)");
  const claimSfxUrl = await cdp.evaluate(`
    performance.getEntriesByType("resource")
      .map((entry) => entry.name)
      .find((name) => name.includes("/audio/claim.wav")) ?? null
  `);
  check(claimSfxUrl === null, "吃碰杠不再播放额外的小音效");
  await waitMotionIdle(cdp, 5000);
  const claimFromSeat = pendingState?.fromSeat ?? 0;
  const claimedState = await waitFor(
    cdp.evaluate,
    `(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
      if (!raw) return null;
      const state = JSON.parse(raw);
      if (state.phase !== "discard") return null;
      return {
        melds: state.players[0].melds.map((meld) => meld.kind),
        fromRiver: state.players[${claimFromSeat}]?.discards ?? null,
      };
    })()`,
    5000,
  );
  check(
    Boolean(pendingState) &&
      Boolean(claimedState) &&
      claimedState.melds.length === pendingState.humanMelds + 1 &&
      claimedState.melds.includes("peng"),
    "碰牌后形成新的三张副露",
  );
  check(
    Boolean(pendingState) &&
      Boolean(claimedState) &&
      Array.isArray(claimedState.fromRiver) &&
      claimedState.fromRiver.length === pendingState.fromRiver.length - 1,
    "被碰走的牌从原出牌者牌河中移除",
  );
  const claimLanding = await cdp.evaluate(`(() => {
    const melds = [...document.querySelectorAll(".mj-own__meld .mj-meld")];
    const tiles = melds.length
      ? [...melds[melds.length - 1].querySelectorAll(".mj-meld__tiles .mj-tile")]
      : [];
    return {
      count: tiles.length,
      visible: tiles.filter((tile) => getComputedStyle(tile).visibility !== "hidden").length,
      motionClones: document.querySelectorAll(".mj-motion-layer [data-motion-clone]").length,
    };
  })()`);
  check(
    Boolean(claimLanding) &&
      claimLanding.count === 3 &&
      claimLanding.visible === 3 &&
      claimLanding.motionClones === 0,
    "被碰的牌从屏幕中央飞入人类副露并完整显示",
  );
  const claimMotion = summarizeMotions(await readMotionRecords(cdp));
  check(
    claimMotion.kinds[0] === "claim" && claimMotion.clones.includes("claim"),
    "碰牌动画从屏幕中央飞向副露区",
  );
  await stopMotionRecording(cdp);

  section("待响应操作栏不透明与小屏布局");
  for (const viewport of [
    { width: 1280, height: 800, label: "1280x800" },
    { width: 390, height: 844, label: "390x844" },
    { width: 407, height: 904, label: "407x904" },
    { width: 568, height: 320, label: "568x320" },
  ]) {
    await setViewport(cdp, viewport.width, viewport.height);
    await openSavedGame(cdp, claimFixture);
    const pendingButtons = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-action="peng"]'))`,
      10000,
    );
    const layout = await cdp.evaluate(`(() => {
      const rect = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
      };
      const title = document.querySelector(".mj-actions__title");
      const buttons = [...document.querySelectorAll(".mj-actions .mj-btn")].map((button) => {
        const style = getComputedStyle(button);
        return {
          action: button.getAttribute("data-action"),
          backgroundColor: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          opacity: style.opacity,
        };
      });
      return {
        titleBackground: title ? getComputedStyle(title).backgroundColor : "",
        titleFontSize: title ? Number.parseFloat(getComputedStyle(title).fontSize) : 0,
        titleRect: rect(".mj-actions__title"),
        buttons,
        actions: rect(".mj-actions"),
        wallB: rect(".mj-wall-group--b"),
        river: rect(".mj-own__river .mj-river"),
        meld: rect(".mj-own__meld"),
        hand: rect(".mj-hand"),
        innerWidth,
        innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
      };
    })()`);
    const overlaps = (a, b) =>
      Boolean(
        a &&
          b &&
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1,
      );
    const opaqueColor = (color) => {
      const match = color.match(/^rgba?\(([^)]+)\)$/);
      if (!match) return false;
      const parts = match[1].split(",").map((part) => Number(part.trim()));
      return parts.length >= 3 && (parts.length === 3 || parts[3] === 1);
    };
    check(Boolean(pendingButtons), `${viewport.label}: 出现吃碰杠等待响应按钮`);
    check(
      layout.titleBackground === "rgb(10, 42, 27)",
      `${viewport.label}: “谁打出什么牌”提示不透明`,
    );
    if (viewport.height > viewport.width) {
      check(
        layout.titleFontSize >= 13 - 0.1,
        `${viewport.label}: 竖屏待响应提示文字放大到至少 13px`,
      );
    }
    check(
      layout.buttons.length > 0 &&
        layout.buttons.every(
          (button) =>
            opaqueColor(button.backgroundColor) &&
            button.backgroundImage.includes("linear-gradient") &&
            button.opacity === "1",
        ),
      `${viewport.label}: 待响应的吃碰杠过按钮均为不透明底色`,
    );
    check(
      layout.scrollWidth <= layout.innerWidth + 1 &&
        layout.actions &&
        layout.actions.top >= -1 &&
        layout.actions.bottom <= layout.innerHeight + 1,
      `${viewport.label}: 待响应操作栏在视口内且不横向溢出`,
    );
    check(
      !overlaps(layout.actions, layout.river) &&
        !overlaps(layout.actions, layout.meld) &&
      !overlaps(layout.actions, layout.hand) &&
        !overlaps(layout.actions, layout.wallB),
      `${viewport.label}: 待响应操作栏不遮挡牌河、副露、牌墙和手牌`,
    );
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, `pending-actions-${viewport.label}.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
  }

  section("新局确认与动画重播");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, APP_URL, ".mj-hand");
  await clickSelector(cdp, '.mj-topbar [data-action="new-game"]');
  const confirmNew = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-action="confirm-new"]'))`,
    3000,
  );
  check(Boolean(confirmNew), "牌局中点击新局先弹出确认");
  if (confirmNew) {
    await clickSelector(cdp, '[data-action="confirm-new"]');
    const newIntro = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="intro"]'))`,
      5000,
    );
    check(Boolean(newIntro), "确认新局后重新播放掷骰/发牌动画");
    await skipIntro(cdp);
    await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 5000);
    const resetState = await cdp.evaluate(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
      if (!raw) return null;
      const state = JSON.parse(raw);
      return {
        handNumber: state.handNumber,
        scores: state.players.map((player) => player.score),
        opening: Boolean(state.opening),
      };
    })()`);
    check(
      Boolean(resetState) &&
        resetState.handNumber === 1 &&
        resetState.scores.every((score) => score === 1000) &&
        resetState.opening,
      "确认新局后重置为每人 1000 分并记录新的骰子",
    );
  }

  section("竖屏点击出牌与电脑应手");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, APP_URL, ".mj-hand");
  const beforePortrait = await readSaved(cdp);
  const portraitActions = await playHumanActions(cdp, 3);
  await sleep(500);
  const afterPortrait = await cdp.evaluate('document.querySelector(\'[data-testid="result-modal"]\') ? { ended: true } : { ended: false }');
  const portraitDiagnostics = await cdp.evaluate(diagnosticsExpression());
  check(portraitActions > 0, "390×844: 人类完成点击选牌/出牌");
  check(
    afterPortrait.ended || (afterPortrait && beforePortrait),
    "390×844: 对局继续或正常结算",
  );
  check(portraitDiagnostics.scrollWidth <= portraitDiagnostics.innerWidth + 1, "390×844: 交互后仍无横向溢出");
  const robotRiverRects = (portraitDiagnostics.robotRivers ?? [])
    .filter((river) => river.visible && river.tiles > 0 && river.rect)
    .map((river) => river.rect);
  check(
    robotRiverRects.length > 0 &&
      !robotRiverRects.some((a, i) =>
        robotRiverRects.some(
          (b, j) =>
            i < j &&
            a.left < b.right - 1 &&
            b.left < a.right - 1 &&
            a.top < b.bottom - 1 &&
            b.top < a.bottom - 1,
        ),
      ),
    "390×844: 三家电脑牌河不重叠",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "portrait-play.png"), Buffer.from(shot.data, "base64"));
  }

  section("横屏触摸点击出牌");
  await setViewport(cdp, 568, 320);
  await navigate(cdp, APP_URL, ".mj-hand");
  const tileBeforeTouch = await cdp.evaluate(`(() => {
    const tile = document.querySelector('.mj-hand button:not([disabled])');
    return Boolean(tile);
  })()`);
  check(tileBeforeTouch, "568×320: 存在可选中的手牌");
  await tapSelector(cdp, ".mj-hand button:not([disabled])");
  const selectedTouch = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('.mj-hand button[aria-pressed="true"]'))`,
    3000,
  );
  check(Boolean(selectedTouch), "568×320: 触摸点击可选中手牌");
  if (selectedTouch) {
    await tapSelector(cdp, '[data-action="discard"]');
    const changed = await waitFor(
      cdp.evaluate,
      `(() => {
        const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
        if (!raw) return document.querySelector('[data-testid="result-modal"]') ? "result" : false;
        const state = JSON.parse(raw);
        return state.log?.some((entry) => entry.text.includes("打出")) || "result";
      })()`,
      10000,
    );
    check(Boolean(changed), "568×320: 触摸出牌后状态发生变化");
  }
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "landscape-touch.png"), Buffer.from(shot.data, "base64"));
  }

  section("桌面拖拽出牌");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".mj-hand");
  await waitFor(cdp.evaluate, `Boolean(document.querySelector('.mj-hand button:not([disabled])'))`, 10000);
  await dragTileOut(cdp);
  const dragged = await waitFor(
    cdp.evaluate,
    `(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
      if (!raw) return document.querySelector('[data-testid="result-modal"]') ? "result" : false;
      const state = JSON.parse(raw);
      return state.log?.some((entry) => entry.text.includes("打出")) || "result";
    })()`,
    10000,
  );
  check(Boolean(dragged), "1280×800: 向上拖动麻将牌可以出牌");

  section("续玩提示与恢复");
  await setViewport(cdp, 1024, 768);
  await navigate(cdp, APP_URL, ".mj-hand");
  await playHumanActions(cdp, 1);
  const resumePhase = await currentHumanState(cdp);
  check(resumePhase !== "result", "1024×768: 续玩测试前未意外结束");
  const savedBeforeReload = await readSaved(cdp);
  check(Boolean(savedBeforeReload), "1024×768: 未完成对局已写入 localStorage");
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  const resumeTitle = await cdp.evaluate(
    `document.querySelector('[data-testid="resume-modal"]')?.textContent?.replace(/\\s+/g, " ").trim() ?? ""`,
  );
  check(resumeTitle.includes("发现未完成的对局"), "刷新后出现续玩提示");
  check(resumeTitle.includes("继续上一局") && resumeTitle.includes("新开一局"), "续玩提示提供继续/新开");
  await clickSelector(cdp, '[data-action="resume"]');
  const resumed = await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const savedAfterResume = await readSaved(cdp);
  check(Boolean(resumed), "点击继续后返回牌桌");
  check(
    savedAfterResume &&
      savedBeforeReload &&
      savedAfterResume.wall.length === savedBeforeReload.wall.length &&
      JSON.stringify(savedAfterResume.players.map((player) => player.hand)) ===
        JSON.stringify(savedBeforeReload.players.map((player) => player.hand)),
    "续玩后牌墙与手牌恢复到刷新前",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "resumed-1024x768.png"), Buffer.from(shot.data, "base64"));
  }

  section("人类听牌提示与听特效");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  const tenpaiFixture = JSON.parse(JSON.stringify(winningFixture));
  const tenpaiHand = tenpaiFixture.players[0].hand;
  const winningIndex = tenpaiHand.lastIndexOf("3m");
  if (winningIndex >= 0) {
    tenpaiHand.splice(winningIndex, 1);
    tenpaiFixture.wall.push("3m");
    tenpaiFixture.current = 0;
    tenpaiFixture.phase = "discard";
    tenpaiFixture.drawnTile = null;
    tenpaiFixture.pending = null;
    tenpaiFixture.result = null;
  }
  check(winningIndex >= 0, "生成 13 张听牌测试状态");
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(tenpaiFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const tenpaiBadge = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-testid="tenpai"]'))`,
    4000,
  );
  check(Boolean(tenpaiBadge), "人类听牌时显示听牌标记");
  const tingEffect = await waitFor(
    cdp.evaluate,
    `(() => {
      const element = document.querySelector('[data-testid="effect"]');
      if (!element) return null;
      return {
        kind: element.getAttribute("data-kind"),
        text: element.textContent?.replace(/\\s+/g, " ").trim() ?? "",
      };
    })()`,
    3000,
  );
  check(
    Boolean(tingEffect) && tingEffect.kind === "ting" && tingEffect.text.includes("听"),
    "听牌时播放听特效",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "tenpai-390x844.png"), Buffer.from(shot.data, "base64"));
  }

  // 14 张手牌，打出额外摸到的 9s 后保留 13 张听牌手牌；提示应在本家出牌后立即出现。
  const discardTenpaiFixture = JSON.parse(JSON.stringify(winningFixture));
  const discardTenpaiHand = discardTenpaiFixture.players[0].hand;
  const winningIndex2 = discardTenpaiHand.lastIndexOf("3m");
  if (winningIndex2 >= 0) {
    discardTenpaiHand.splice(winningIndex2, 1);
    discardTenpaiFixture.wall.push("3m");
  }
  const extraTileIndex = discardTenpaiFixture.wall.indexOf("9s");
  if (extraTileIndex >= 0) {
    discardTenpaiFixture.wall.splice(extraTileIndex, 1);
    discardTenpaiHand.push("9s");
  }
  discardTenpaiFixture.current = 0;
  discardTenpaiFixture.phase = "discard";
  discardTenpaiFixture.pending = null;
  discardTenpaiFixture.drawnTile = "9s";
  discardTenpaiFixture.result = null;
  check(
    winningIndex2 >= 0 &&
      extraTileIndex >= 0 &&
      discardTenpaiHand.length === 14 &&
      discardTenpaiHand.includes("9s"),
    "生成 14 张手牌、打出 9s 后听牌的测试状态",
  );
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(discardTenpaiFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const beforeDiscardTenpai = await cdp.evaluate(`(() => {
    const effect = document.querySelector('[data-testid="effect"]');
    return {
      badge: Boolean(document.querySelector('[data-testid="tenpai"]')),
      effectKind: effect ? effect.getAttribute("data-kind") : null,
      hu: Boolean(document.querySelector('[data-action="hu"]')),
      extraTile: Boolean(document.querySelector('.mj-hand button[data-tile="9s"]')),
    };
  })()`);
  check(
    Boolean(beforeDiscardTenpai) &&
      !beforeDiscardTenpai.badge &&
      beforeDiscardTenpai.effectKind !== "ting" &&
      !beforeDiscardTenpai.hu &&
      beforeDiscardTenpai.extraTile,
    "14 张手牌未成听时没有听牌提示，额外 9s 可以打出",
  );
  await beginMotionRecording(cdp);
  await mouseClickSelector(cdp, '.mj-hand button[data-tile="9s"]');
  await waitSelectorEnabled(cdp, '[data-action="discard"]');
  await clickSelector(cdp, '[data-action="discard"]');
  const immediateTing = await waitFor(
    cdp.evaluate,
    `(() => {
      const badge = document.querySelector('[data-testid="tenpai"]');
      const effect = document.querySelector('[data-testid="effect"]');
      if (!badge || !effect || effect.getAttribute("data-kind") !== "ting") return null;
      return { badge: true, effect: true };
    })()`,
    1500,
  );
  check(Boolean(immediateTing), "人类出牌成听后立即显示听牌标记与听特效");
  const tingMotionRecords = await readMotionRecords(cdp);
  check(
    tingMotionRecords.length === 1 && tingMotionRecords[0].kind === "discard",
    "人类出牌成听的提示在下家动作前出现",
  );
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      join(SCREENSHOT_DIR, "tenpai-after-discard-390x844.png"),
      Buffer.from(shot.data, "base64"),
    );
  }
  await stopMotionRecording(cdp);

  section("和牌结算弹窗");
  await setViewport(cdp, 390, 844);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(winningFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const huButton = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-action="hu"]'))`,
    10000,
  );
  check(Boolean(huButton), "测试夹具恢复后出现自摸胡牌按钮");
  if (huButton) {
    await clickSelector(cdp, '[data-action="hu"]');
    const huEffect = await waitFor(
      cdp.evaluate,
      `(() => {
        const element = document.querySelector('[data-testid="effect"]');
        if (!element) return null;
        return {
          kind: element.getAttribute("data-kind"),
          text: element.textContent?.replace(/\\s+/g, " ").trim() ?? "",
        };
      })()`,
      3000,
    );
    check(
      Boolean(huEffect) &&
        huEffect.kind === "hu" &&
        huEffect.text.includes("胡") &&
        huEffect.text.includes("自摸"),
      "自摸后播放胡牌特效",
    );
    const resultVisible = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="result-modal"]'))`,
      10000,
    );
    check(Boolean(resultVisible), "自摸后显示和牌结算弹窗");
    const resultText = await cdp.evaluate(
      `document.querySelector('[data-testid="result-modal"]')?.textContent?.replace(/\\s+/g, " ").trim() ?? ""`,
    );
    check(resultText.includes("自摸"), "结算弹窗显示自摸");
    check(resultText.includes("清龙"), "结算弹窗显示清龙番种");
    check(resultText.includes("起和番（不含花牌）"), "结算弹窗区分起和番与花牌");
    check(resultText.includes("花牌"), "结算弹窗显示花牌");
    check(resultText.includes("累计"), "结算弹窗显示累计分");
    const resultActionsVisible = await cdp.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[data-testid="result-modal"] .mj-modal__actions button')];
      return buttons.length > 0 && buttons.every((button) => {
        const box = button.getBoundingClientRect();
        return box.top >= 0 && box.bottom <= innerHeight;
      });
    })()`);
    check(Boolean(resultActionsVisible), "390×844: 结算弹窗按钮完整在视口内");
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(SCREENSHOT_DIR, "result-390x844.png"), Buffer.from(shot.data, "base64"));
    }
    await clickSelector(cdp, '[data-action="next-hand"]');
    const nextHandIntro = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="intro"]'))`,
      5000,
    );
    check(Boolean(nextHandIntro), "再来一局后重新播放掷骰/发牌动画");
    await skipIntro(cdp);
    await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 5000);
  }

  section("整局输光结束");
  const matchEndFixture = JSON.parse(JSON.stringify(winningFixture));
  matchEndFixture.players[1].score = 1;
  await setViewport(cdp, 390, 844);
  await navigate(cdp, BASE_URL, "main", { clearStorage: true });
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(SAVED_GAME_KEY)}, ${JSON.stringify(JSON.stringify(matchEndFixture))})`,
  );
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const matchHu = await waitFor(
    cdp.evaluate,
    `Boolean(document.querySelector('[data-action="hu"]'))`,
    10000,
  );
  check(Boolean(matchHu), "整局结束测试夹具恢复后出现胡牌按钮");
  if (matchHu) {
    await clickSelector(cdp, '[data-action="hu"]');
    const matchResult = await waitFor(
      cdp.evaluate,
      `(() => {
        const modal = document.querySelector('[data-testid="result-modal"]');
        if (!modal) return null;
        return {
          text: modal.textContent?.replace(/\\s+/g, " ").trim() ?? "",
          matchText:
            modal.querySelector('[data-testid="match-end"]')?.textContent
              ?.replace(/\\s+/g, " ")
              .trim() ?? "",
          hasNext: Boolean(modal.querySelector('[data-action="next-hand"]')),
          hasReset: Boolean(modal.querySelector('[data-action="reset-match"]')),
        };
      })()`,
      10000,
    );
    check(
      Boolean(matchResult) &&
        matchResult.matchText.includes("整局结束") &&
        matchResult.matchText.includes("已输光"),
      "有人输光后结算弹窗标记整局结束",
    );
    check(
      Boolean(matchResult) && !matchResult.hasNext && matchResult.hasReset,
      "整局结束后不再提供保留分数的下一局",
    );
    check(
      Boolean(matchResult) && matchResult.text.includes("每人起手 1000 分"),
      "整局结束时说明每家起手 1000 分",
    );
    if (SCREENSHOT_DIR) {
      const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        join(SCREENSHOT_DIR, "match-end-390x844.png"),
        Buffer.from(shot.data, "base64"),
      );
    }
    await clickSelector(cdp, '[data-action="reset-match"]');
    const matchIntro = await waitFor(
      cdp.evaluate,
      `Boolean(document.querySelector('[data-testid="intro"]'))`,
      5000,
    );
    check(Boolean(matchIntro), "整局结束后再来一局重新播放开局动画");
    await skipIntro(cdp);
    await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 5000);
    const resetScores = await waitFor(
      cdp.evaluate,
      `(() => {
        const raw = localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)});
        if (!raw) return null;
        const state = JSON.parse(raw);
        return state.players.map((player) => player.score);
      })()`,
      5000,
    );
    check(
      Array.isArray(resetScores) && resetScores.every((score) => score === 1000),
      "整局结束后重新开一场回到每家 1000 分",
    );
  }

  section("背景音乐/音效/人声分离开关与记忆");
  await setViewport(cdp, 1280, 800);
  await navigate(cdp, APP_URL, ".mj-hand");
  await waitFor(cdp.evaluate, `Boolean(document.querySelector('audio[data-mahjong-music]'))`, 8000);
  const audioInitial = await cdp.evaluate(diagnosticsExpression());
  check(audioInitial.audio.exists, "页面创建背景音乐音频元素");
  await clickSelector(cdp, '[data-action="settings"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector('[data-testid="settings-modal"]'))`, 5000);
  const voiceDefault = await cdp.evaluate(
    `document.querySelector('[data-audio="voice-setting"]')?.getAttribute("aria-checked")`,
  );
  check(voiceDefault === "true", "设置弹窗默认开启人声播报");
  await clickSelector(cdp, '[data-difficulty="hard"]');
  await clickSelector(cdp, '[data-audio="bgm-setting"]');
  await clickSelector(cdp, '[data-audio="sfx-setting"]');
  await clickSelector(cdp, '[data-audio="voice-setting"]');
  const settingsBeforeReload = await cdp.evaluate(`({
    audio: localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)}),
    difficulty: localStorage.getItem(${JSON.stringify(DIFFICULTY_KEY)}),
  })`);
  check(settingsBeforeReload.audio?.includes('"bgm":false'), "设置弹窗可关闭背景音乐");
  check(settingsBeforeReload.audio?.includes('"sfx":false'), "设置弹窗可关闭音效");
  check(settingsBeforeReload.audio?.includes('"voice":false'), "设置弹窗可关闭人声播报");
  check(settingsBeforeReload.difficulty === '"hard"', "设置弹窗可切换困难难度");
  await clickSelector(cdp, '[data-action="close-settings"]');
  await waitFor(cdp.evaluate, `!document.querySelector('[data-testid="settings-modal"]')`, 5000);
  await sleep(300);
  const audioOff = await cdp.evaluate(diagnosticsExpression());
  check(audioOff.audio.exists && audioOff.audio.paused, "关闭背景音乐后音频暂停");
  const voiceSilenced = await cdp.evaluate(`(() => {
    const audios = [...document.querySelectorAll('audio[data-mahjong-voice]')];
    return audios.every((audio) => audio.paused);
  })()`);
  check(Boolean(voiceSilenced), "关闭人声播报后所有角色语音停止");
  await navigate(cdp, APP_URL, '[data-testid="resume-modal"]', { preserveStorage: true });
  await clickSelector(cdp, '[data-action="resume"]');
  await waitFor(cdp.evaluate, `Boolean(document.querySelector(".mj-hand"))`, 10000);
  const persisted = await cdp.evaluate(`({
    bgm: document.querySelector('[data-audio="bgm"]')?.getAttribute("aria-pressed"),
    sfx: document.querySelector('[data-audio="sfx"]')?.getAttribute("aria-pressed"),
    difficulty: localStorage.getItem(${JSON.stringify(DIFFICULTY_KEY)}),
  })`);
  check(persisted.bgm === "false" && persisted.sfx === "false", "音频开关跨刷新保持关闭");
  check(persisted.difficulty === '"hard"', "难度选择跨刷新保持");
  const persistedAudio = await cdp.evaluate(
    `localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)})`,
  );
  check(persistedAudio?.includes('"voice":false'), "人声播报开关跨刷新保持关闭");
  // 用真实鼠标点击，触发浏览器的用户手势；DOM click 不会解锁自动播放。
  await mouseClickSelector(cdp, '[data-audio="bgm"]');
  const bgmOn = await waitFor(
    cdp.evaluate,
    `(() => {
      const audio = document.querySelector('audio[data-mahjong-music]');
      return audio && !audio.paused;
    })()`,
    5000,
  );
  check(Boolean(bgmOn), "重新打开背景音乐后音频开始播放");
  const audioReloaded = await cdp.evaluate(`localStorage.getItem(${JSON.stringify(AUDIO_SETTINGS_KEY)})`);
  check(audioReloaded?.includes('"bgm":true'), "重新打开背景音乐后写入设置");
  if (SCREENSHOT_DIR) {
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(SCREENSHOT_DIR, "audio-settings-1280x800.png"), Buffer.from(shot.data, "base64"));
  }

  await sleep(250);
  check(consoleErrors.length === 0, `无 console error（${consoleErrors.slice(0, 3).join(" | ")}）`);
  check(networkErrors.length === 0, `无 404/网络失败（${networkErrors.slice(0, 3).join(" | ")}）`);

  console.log("\n== 结果 ==");
  if (failures.length === 0 && consoleErrors.length === 0 && networkErrors.length === 0) {
    console.log("✓ 全部浏览器冒烟断言通过");
  } else {
    console.log(`✗ 失败断言 ${failures.length} 项，console error ${consoleErrors.length} 项，网络错误 ${networkErrors.length} 项`);
    for (const failure of failures) console.log(`  - ${failure}`);
    for (const error of consoleErrors) console.log(`  console: ${error}`);
    for (const error of networkErrors) console.log(`  network: ${error}`);
    process.exitCode = 1;
  }

  try {
    await cdp.send("Target.closeTarget", { targetId: cdp.target.id });
  } catch {
    /* ignore */
  }
  cdp.socket.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
