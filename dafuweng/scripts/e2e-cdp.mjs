#!/usr/bin/env node
/**
 * 大富翁浏览器冒烟测试（Chrome DevTools Protocol，真实鼠标事件点击）。
 *
 * 覆盖：
 * - 大厅六张卡与「大富翁 → /dafuweng/」入口，围棋/五子棋仍为占位；
 * - 角色选择 6 人、选择角色、开始对局；
 * - 长安 48 格、十一坊、45° 等距棋盘（Canvas + 镜头全图/跟随）、四家信息、街坊卡片与操作栏；
 * - 掷骰走子、买地、再次走到后升级、一次停留只能做一个动作、收租、事件卡、
 *   按街坊结算的随机天灾、结束一局；
 * - 未完成对局刷新后「继续上一局」恢复；
 * - 9 个目标视口的布局检查：无横向溢出、无主要区域重叠、按钮可见；
 * - 每局只请求上场 4 位角色的 32 张 8 方向精灵表，不加载其余 2 人；
 * - v3 底图、八景名楼、四角与高件表在进入对局后加载；
 * - 无 console error、无 404。
 *
 * 需要先启动带 --remote-debugging-port 的 Chrome，并把网页大厅与 dafuweng/ 放到
 * BASE_URL 根目录（默认 http://127.0.0.1:8095/）。
 * 用法：BASE_URL=http://127.0.0.1:8095/ CDP_URL=http://127.0.0.1:9222 node scripts/e2e-cdp.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:8095/";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR;
const SAVED_GAME_KEY = "dafuweng:saved-game:v2";
const APP_URL = new URL("dafuweng/", BASE_URL).href;
const VIEWPORTS = [
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 640],
  [320, 568],
  [568, 320],
  [667, 375],
  [844, 390],
];
const EVENT_IDS = [
  "changan-silk",
  "changan-exam",
  "changan-qujiang",
  "changan-daming",
  "changan-xingyuan",
  "changan-relay",
  "changan-dongshi",
  "changan-curfew",
  "changan-liuyin",
  "changan-bell",
  "changan-westmarket",
  "changan-canal",
  "changan-lantern",
  "changan-tea",
  "changan-nuoxi",
  "changan-kora",
  "god-caishen",
  "god-shuaishen",
  "god-lucky",
  "disaster-fire",
  "disaster-flood",
  "disaster-quake",
  "disaster-locust",
];

const failures = [];
const consoleErrors = [];
const networkErrors = [];
const spriteRequests = new Map();
const v3ArtRequests = new Set();
let shotIndex = 0;

function fail(message) {
  failures.push(message);
  console.log(`✗ ${message}`);
}

function pass(message) {
  console.log(`✓ ${message}`);
}

function assert(condition, message) {
  if (condition) pass(message);
  else fail(message);
}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function pageTarget() {
  const response = await fetch(`${CDP_URL}/json`);
  const targets = await response.json();
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("找不到可调试的 Chrome 页面，请先启动 headless Chrome");
  return page.webSocketDebuggerUrl;
}

class Client {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    this.ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
        else pending.resolve(message.result);
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
  }

  async open() {
    await new Promise((resolveOpen, reject) => {
      this.ws.addEventListener("open", resolveOpen, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
  }

  onEvent(listener) {
    this.listeners.push(listener);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveSend, reject) => {
      this.pending.set(id, { resolve: resolveSend, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        `${result.exceptionDetails.text}: ${result.exceptionDetails.exception?.description ?? ""}`,
      );
    }
    return result.result?.value;
  }
}

function watchEvents(client) {
  client.onEvent((message) => {
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      const text = message.params.args
        .map((arg) => arg.value ?? arg.description ?? "")
        .join(" ");
      consoleErrors.push(text);
    }
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params.exceptionDetails;
      consoleErrors.push(details.exception?.description ?? details.text);
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      consoleErrors.push(message.params.entry.text);
    }
    if (message.method === "Network.responseReceived") {
      const response = message.params.response;
      if (response.status >= 400) networkErrors.push(`${response.status} ${response.url}`);
      const match = response.url.match(
        /\/dafuweng\/sprites\/([a-z]+)-(down|down-right|right|up-right|up|up-left|left|down-left)\.webp(?:\?.*)?$/,
      );
      if (match) spriteRequests.set(`${match[1]}-${match[2]}`, match[1]);
      const v3Match = response.url.match(
        /\/dafuweng\/(maps\/changan-base\.webp|art\/changan\/(?:major-landmarks|corners|props)\.webp)(?:\?.*)?$/,
      );
      if (v3Match) v3ArtRequests.add(v3Match[1]);
    }
    if (message.method === "Network.loadingFailed") {
      const error = message.params.errorText ?? "";
      if (!error.includes("ERR_ABORTED") && !error.includes("ERR_CANCELED")) {
        networkErrors.push(`${error} ${message.params.requestId}`);
      }
    }
  });
}

async function setViewport(client, width, height) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
    screenOrientation: { type: width > height ? "landscapePrimary" : "portraitPrimary", angle: 0 },
  });
  await sleep(260);
}

async function waitFor(client, selector, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await client.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)) return;
    await sleep(120);
  }
  throw new Error(`等待 ${selector} 超时`);
}

/** 导航并等新文档加载完成；用文档标记区分同一地址的两次导航。 */
async function navigate(client, url, timeout = 15000) {
  await client.eval("window.__dwE2eMark = true").catch(() => {});
  await client.send("Page.navigate", { url });
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const state = await client
      .eval(`({ ready: document.readyState, marked: Boolean(window.__dwE2eMark), href: location.href })`)
      .catch(() => null);
    if (state && !state.marked && state.ready === "complete" && state.href === url) return;
    await sleep(120);
  }
  throw new Error(`等待导航 ${url} 超时`);
}

async function waitForEnabled(client, selector, timeout = 15000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const state = await client.eval(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return "missing";
      const style = getComputedStyle(element);
      if (element.disabled || style.pointerEvents === "none" || style.visibility === "hidden") return "disabled";
      return "ready";
    })()`);
    if (state === "ready") return;
    await sleep(120);
  }
  throw new Error(`等待可点击元素 ${selector} 超时`);
}

async function click(client, selector) {
  await waitForEnabled(client, selector);
  const rect = await client.eval(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    element.scrollIntoView({ block: "center", inline: "center" });
    const box = element.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height };
  })()`);
  if (!rect || rect.width < 1 || rect.height < 1) throw new Error(`元素 ${selector} 不可见`);
  await sleep(80);
  const current = await client.eval(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  if (!current) throw new Error(`元素 ${selector} 在滚动后消失`);
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: current.x,
    y: current.y,
    button: "none",
  });
  await client.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: current.x,
    y: current.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: current.x,
    y: current.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
}

async function screenshot(client, name) {
  if (!SCREENSHOT_DIR) return;
  await mkdir(SCREENSHOT_DIR, { recursive: true });
  const result = await client.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  shotIndex += 1;
  const target = resolve(SCREENSHOT_DIR, `${String(shotIndex).padStart(2, "0")}-${name}.png`);
  await writeFile(target, Buffer.from(result.data, "base64"));
}

async function readSavedGame(client) {
  return client.eval(`JSON.parse(localStorage.getItem(${JSON.stringify(SAVED_GAME_KEY)}))`);
}

async function injectAndResume(client, mutate) {
  await client.eval(`(() => {
    const key = ${JSON.stringify(SAVED_GAME_KEY)};
    const state = JSON.parse(localStorage.getItem(key));
    state.phase = "await-roll";
    state.current = 0;
    state.round = 1;
    state.turn = 1;
    state.pendingTile = null;
    state.pendingCard = null;
    state.result = null;
    state.lastRoll = null;
    state.ownership = {};
    for (const player of state.players) {
      player.cash = 30000;
      player.position = 0;
      player.jailTurns = 0;
      player.bankrupt = false;
    }
    ${mutate}
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  })()`);
  await client.send("Page.reload", { ignoreCache: true });
  await waitFor(client, '[data-testid="character-select"]');
  await waitFor(client, '[data-testid="resume-modal"]');
  await click(client, '[data-action="resume"]');
  await waitFor(client, '[data-testid="game-screen"]');
  await sleep(350);
}

async function layoutSnapshot(client) {
  return client.eval(`(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, height: box.height };
    };
    const game = document.querySelector(".dw-game");
    if (game) game.scrollTop = 0;
    const selectors = {
      topbar: ".dw-topbar",
      players: ".dw-area-players",
      board: ".dw-area-board",
      city: ".dw-area-city",
      actions: ".dw-area-actions",
    };
    const rects = {};
    for (const [key, selector] of Object.entries(selectors)) rects[key] = rect(selector);
    return {
      viewport: [innerWidth, innerHeight],
      documentScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      gameScrollWidth: game?.scrollWidth ?? 0,
      gameClientWidth: game?.clientWidth ?? 0,
      gameScrollHeight: game?.scrollHeight ?? 0,
      gameClientHeight: game?.clientHeight ?? 0,
      rects,
      boardCanvas: Boolean(document.querySelector(".dw-iso__canvas")),
      boardControls: document.querySelectorAll(".dw-iso__controls [data-action]").length,
      players: document.querySelectorAll(".dw-player").length,
    };
  })()`);
}

function intersects(a, b) {
  if (!a || !b) return false;
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
}

async function checkGameViewport(client, width, height) {
  await setViewport(client, width, height);
  await sleep(200);
  const snapshot = await layoutSnapshot(client);
  const label = `${width}×${height}`;
  assert(
    snapshot.documentScrollWidth <= width + 1 && snapshot.bodyScrollWidth <= width + 1,
    `${label} 无页面横向溢出`,
  );
  assert(
    snapshot.gameScrollWidth <= snapshot.gameClientWidth + 1,
    `${label} 对局区域无横向溢出`,
  );
  assert(
    snapshot.gameScrollHeight <= snapshot.gameClientHeight + 1,
    `${label} 对局区域无需纵向滚动（${snapshot.gameScrollHeight} ≤ ${snapshot.gameClientHeight}）`,
  );
  assert(
    snapshot.boardCanvas && snapshot.boardControls === 4 && snapshot.players === 4,
    `${label} 等距棋盘、镜头控制与四家信息完整`,
  );

  const { rects } = snapshot;
  for (const key of ["players", "board", "city", "actions"]) {
    const box = rects[key];
    assert(Boolean(box && box.width > 40 && box.height > 30), `${label} ${key} 区域可见`);
  }
  for (const key of ["players", "board", "city", "actions"]) {
    const box = rects[key];
    if (!box) continue;
    assert(
      box.left >= -1 && box.right <= width + 1 && box.top >= -1 && box.bottom <= height + 1,
      `${label} ${key} 在视口内`,
    );
  }
  assert(Boolean(rects.topbar && rects.topbar.bottom <= rects.board.top + 1), `${label} 顶栏不遮挡棋盘`);
  const keys = ["players", "board", "city", "actions"];
  let overlap = null;
  for (let i = 0; i < keys.length; i += 1) {
    for (let j = i + 1; j < keys.length; j += 1) {
      if (intersects(rects[keys[i]], rects[keys[j]])) overlap = `${keys[i]}/${keys[j]}`;
    }
  }
  assert(!overlap, `${label} 四家信息、棋盘、城市卡片与操作栏互不遮挡${overlap ? `（${overlap}）` : ""}`);
  if (SCREENSHOT_DIR) await screenshot(client, `game-${label}`);
}

async function main() {
  const client = new Client(await pageTarget());
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Log.enable");
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  watchEvents(client);

  await setViewport(client, 1280, 800);
  await navigate(client, BASE_URL);
  await waitFor(client, "a.game-card");
  await client.eval("localStorage.clear()");
  await navigate(client, BASE_URL);
  await waitFor(client, "a.game-card");

  // 大厅
  const lobby = await client.eval(`(() => {
    const cards = [...document.querySelectorAll(".game-card")].map((card) => ({
      href: card.getAttribute("href"),
      coming: card.classList.contains("is-coming"),
      text: card.textContent.replace(/\\s+/g, " ").trim(),
    }));
    return { cards, meta: document.querySelector('meta[name="description"]')?.content ?? "" };
  })()`);
  assert(lobby.cards.length === 6, "大厅显示六张游戏卡片");
  const dafuweng = lobby.cards.find((card) => card.text.includes("大富翁"));
  assert(Boolean(dafuweng && dafuweng.href === "dafuweng/" && !dafuweng.coming), "大富翁卡片已链接到 dafuweng/");
  assert(Boolean(dafuweng && dafuweng.text.includes("开始游戏")), "大富翁按钮为「开始游戏」");
  assert(lobby.cards.filter((card) => card.coming).length === 2, "围棋、五子棋仍为占位卡片");
  assert(lobby.meta.includes("大富翁已开放"), "大厅 meta description 已更新");

  await click(client, 'a.game-card[href="dafuweng/"]');
  await waitFor(client, '[data-testid="character-select"]');
  const enteredUrl = await client.eval("location.pathname");
  assert(enteredUrl === "/dafuweng/", `从大厅点击进入 ${enteredUrl}`);
  const rosterCount = await client.eval("document.querySelectorAll('[data-character]').length");
  assert(rosterCount === 6, "角色选择界面展示 6 位水浒人物");
  await sleep(250);
  if (SCREENSHOT_DIR) await screenshot(client, "select-1280x800");

  await click(client, '[data-action="open-settings"]');
  await waitFor(client, '[data-testid="settings-modal"]');
  const settings = await client.eval(`(() => ({
    difficulties: [...document.querySelectorAll('[data-testid="settings-modal"] [data-difficulty]')].map((node) => node.dataset.difficulty),
    audio: [...document.querySelectorAll('[data-testid="settings-modal"] [data-audio]')].map((node) => node.dataset.audio),
  }))()`);
  assert(
    settings.difficulties.join(",") === "easy,normal,hard",
    "设置弹窗提供简单/普通/困难三档难度",
  );
  assert(
    ["bgm-setting", "sfx-setting", "voice-setting"].every((key) => settings.audio.includes(key)),
    "设置弹窗提供背景音乐、音效、开场白三个独立开关",
  );
  await click(client, '[data-testid="settings-modal"] [data-difficulty="hard"]');
  await click(client, '[data-action="close-settings"]');
  await sleep(250);
  const savedDifficulty = await client.eval("localStorage.getItem('dafuweng:difficulty:v1')");
  assert(savedDifficulty === '"hard"', "难度选择写入 dafuweng:difficulty:v1");

  // 角色选择视口
  for (const [width, height] of VIEWPORTS) {
    await setViewport(client, width, height);
    await sleep(160);
    const selectSnapshot = await client.eval(`(() => {
      const start = document.querySelector('[data-action="start-game"]');
      const bar = document.querySelector(".dw-pick__bar");
      const main = document.querySelector(".dw-pick__main");
      if (!start || !bar || !main) return null;
      const startBox = start.getBoundingClientRect();
      const barBox = bar.getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        start: { left: startBox.left, right: startBox.right, top: startBox.top, bottom: startBox.bottom, width: startBox.width, height: startBox.height },
        bar: { left: barBox.left, right: barBox.right, top: barBox.top, bottom: barBox.bottom },
        mainScrollable: main.scrollHeight > main.clientHeight,
      };
    })()`);
    const label = `${width}×${height}`;
    assert(Boolean(selectSnapshot), `${label} 角色选择界面存在`);
    if (!selectSnapshot) continue;
    assert(
      selectSnapshot.scrollWidth <= width + 1 && selectSnapshot.bodyScrollWidth <= width + 1,
      `${label} 角色选择无横向溢出`,
    );
    assert(
      selectSnapshot.start.left >= -1 &&
        selectSnapshot.start.right <= width + 1 &&
        selectSnapshot.start.top >= -1 &&
        selectSnapshot.start.bottom <= height + 1,
      `${label} 「开始对局」按钮在视口内`,
    );
    assert(
      selectSnapshot.bar.bottom <= height + 1 && selectSnapshot.bar.top >= 0,
      `${label} 角色选择底栏可见`,
    );
    if (SCREENSHOT_DIR) await screenshot(client, `select-${label}`);
    if (selectSnapshot.mainScrollable) {
      // 内容超出时由中间区域滚动，底栏始终可见。
      assert(true, `${label} 角色列表在中间区域可滚动`);
    }
  }

  await setViewport(client, 1280, 800);
  await sleep(200);
  await click(client, '[data-character="wusong"]');
  const selectedName = await client.eval("document.querySelector('.dw-pick__hero-copy h2')?.textContent");
  assert(selectedName === "武松", "点击角色后详情切换到武松");
  await click(client, '[data-action="start-game"]');
  await waitFor(client, '[data-testid="game-screen"]');
  await sleep(650);
  const gameSetup = await readSavedGame(client);
  assert(Array.isArray(gameSetup.players) && gameSetup.players.length === 4, "开局保存四家状态");
  assert(gameSetup.version === 2, "新棋盘的存档版本为 v2");
  const wardCount = await client.eval("document.querySelectorAll('.dw-city-index__item').length");
  assert(wardCount === 11, `长安十一坊名录完整（实际 ${wardCount}）`);
  const activeCharacters = new Set(gameSetup.players.map((player) => player.characterId));
  assert(activeCharacters.has("wusong") && activeCharacters.size === 4, "本局上场角色含武松且共 4 人");

  for (const [width, height] of VIEWPORTS) {
    await checkGameViewport(client, width, height);
  }
  await setViewport(client, 1280, 800);
  await sleep(200);

  await click(client, '[data-action="fit"]');
  await waitForEnabled(client, '[data-action="follow"]');
  const fitPressed = await client.eval(
    `document.querySelector('[data-action="fit"]')?.getAttribute('aria-pressed')`,
  );
  assert(fitPressed === "true", "「全图」按钮可切换为全图视野");
  await click(client, '[data-action="follow"]');
  await sleep(150);
  const followPressed = await client.eval(
    `document.querySelector('[data-action="follow"]')?.getAttribute('aria-pressed')`,
  );
  assert(followPressed === "true", "「跟随」按钮可回到当前角色镜头");

  const spriteIds = new Set(spriteRequests.values());
  assert(spriteRequests.size === 32, `仅请求 32 张精灵表（实际 ${spriteRequests.size}）`);
  assert(
    [...spriteIds].every((id) => activeCharacters.has(id)),
    `精灵只来自上场角色：${[...spriteIds].join("、")}`,
  );
  for (const asset of [
    "maps/changan-base.webp",
    "art/changan/major-landmarks.webp",
    "art/changan/corners.webp",
    "art/changan/props.webp",
  ]) {
    assert(v3ArtRequests.has(asset), `v3 美术已加载：${asset}`);
  }

  // 掷骰 + 买地：刚买下的本回合只能结束，不能立刻升级
  await injectAndResume(client, "state.rngState = 11;");
  await click(client, '[data-action="roll-dice"]');
  await waitForEnabled(client, '[data-action="buy"]');
  const boughtState = await readSavedGame(client);
  assert(boughtState.phase === "await-buy" && boughtState.pendingTile === 3, "掷出 1+2 后停在可购买的曲江池");
  await click(client, '[data-action="buy"]');
  await waitForEnabled(client, '[data-action="end-turn"]');
  const afterBuy = await readSavedGame(client);
  assert(
    afterBuy.ownership["3"]?.owner === 0 &&
      afterBuy.ownership["3"]?.level === 1 &&
      afterBuy.players[0].cash === 28910 &&
      afterBuy.phase === "await-end",
    "买地扣 1,090 两并取得曲江池，本回合只能结束",
  );
  const upgradeAfterBuy = await client.eval(
    `document.querySelectorAll('[data-action="upgrade"]').length`,
  );
  assert(upgradeAfterBuy === 0, "刚买下的地块本次停留不再出现升级按钮");

  // 再次走到自己的地块：可以升一级，升完必须结束，不能连续升级
  await injectAndResume(
    client,
    'state.rngState = 11; state.ownership["3"] = { owner: 0, level: 1 };',
  );
  await click(client, '[data-action="roll-dice"]');
  await waitForEnabled(client, '[data-action="upgrade"]');
  const beforeUpgrade = await readSavedGame(client);
  assert(
    beforeUpgrade.phase === "await-upgrade" && beforeUpgrade.pendingTile === 3,
    "再次走到自己的曲江池，可以选择升级",
  );
  await click(client, '[data-action="upgrade"]');
  await waitForEnabled(client, '[data-action="end-turn"]');
  const afterUpgrade = await readSavedGame(client);
  assert(
    afterUpgrade.ownership["3"]?.level === 2 &&
      afterUpgrade.players[0].cash === 29350 &&
      afterUpgrade.phase === "await-end",
    "本次停留只升一级：曲江池升至 2 级并扣 650 两",
  );
  const upgradeAfterUpgrade = await client.eval(
    `document.querySelectorAll('[data-action="upgrade"]').length`,
  );
  assert(upgradeAfterUpgrade === 0, "升级后本次停留不能再升第二级");
  if (SCREENSHOT_DIR) await screenshot(client, "upgraded-once");

  // 收租
  await injectAndResume(
    client,
    'state.rngState = 11; state.ownership["3"] = { owner: 1, level: 1 };',
  );
  await click(client, '[data-action="roll-dice"]');
  await waitForEnabled(client, '[data-action="end-turn"]');
  const rentState = await readSavedGame(client);
  assert(
    rentState.players[0].cash === 29560 && rentState.players[1].cash === 30440,
    "落在曲江池向武松缴纳 440 两过路费",
  );
  assert(rentState.log.some((entry) => entry.text.includes("过路费")), "对局记录写入过路费");

  // 事件卡
  await injectAndResume(
    client,
    `state.rngState = 1;
     state.players[0].position = 37;
     state.eventDeck = ["changan-silk"];
     state.eventDiscard = ${JSON.stringify(EVENT_IDS)}.filter((id) => id !== "changan-silk");`,
  );
  await click(client, '[data-action="roll-dice"]');
  await waitFor(client, '[data-testid="card-dialog"]');
  const cardTitle = await client.eval("document.querySelector('#dw-card-title')?.textContent");
  assert(cardTitle === "丝路驼铃", `庙会抽到城坊事件卡「${cardTitle}」`);
  await click(client, '[data-action="dismiss-card-modal"]');
  await waitForEnabled(client, '[data-action="end-turn"]');
  const eventState = await readSavedGame(client);
  assert(eventState.players[0].cash === 31800, "丝路驼铃事件增加 1,800 两");
  assert(eventState.pendingCard === null, "收下事件卡后弹窗关闭");

  // 随机天灾：随机毁坏有建筑的街坊
  await injectAndResume(
    client,
    `state.rngState = 1;
     state.players[0].position = 37;
     state.ownership["1"] = { owner: 0, level: 2 };
     state.ownership["2"] = { owner: 2, level: 1 };
     state.eventDeck = ["disaster-fire"];
     state.eventDiscard = ${JSON.stringify(EVENT_IDS)}.filter((id) => id !== "disaster-fire");`,
  );
  await click(client, '[data-action="roll-dice"]');
  await waitFor(client, '[data-testid="card-dialog"]');
  const disasterTitle = await client.eval("document.querySelector('#dw-card-title')?.textContent");
  assert(disasterTitle === "祝融之灾", `庙会抽到随机天灾「${disasterTitle}」`);
  await click(client, '[data-action="dismiss-card-modal"]');
  await waitForEnabled(client, '[data-action="end-turn"]');
  const disasterState = await readSavedGame(client);
  assert(
    disasterState.ownership["1"]?.level === 1 && disasterState.ownership["2"] === undefined,
    "曲江坊天灾：一处降级、一处化为废墟",
  );

  // 结束一局
  await injectAndResume(
    client,
    `state.phase = "await-end";
     state.round = 24;
     for (const seat of [1, 2, 3]) {
       state.players[seat].bankrupt = true;
       state.players[seat].cash = 0;
     }`,
  );
  await click(client, '[data-action="end-turn"]');
  await waitFor(client, '[data-testid="result-modal"]');
  const result = await readSavedGame(client);
  assert(result === null, "结束对局后清除未完成存档");
  const resultTitle = await client.eval("document.querySelector('#dw-result-title')?.textContent");
  assert(Boolean(resultTitle && resultTitle.includes("富甲天下")), `结算弹窗显示胜者（${resultTitle}）`);
  const rankingRows = await client.eval("document.querySelectorAll('.dw-ranking li').length");
  assert(rankingRows === 4, "结算弹窗列出四家排名");
  if (SCREENSHOT_DIR) await screenshot(client, "result");
  await click(client, '[data-action="play-again"]');
  await waitFor(client, '[data-testid="character-select"]');
  assert(
    Boolean(await client.eval("Boolean(document.querySelector('[data-action=\"start-game\"]'))")),
    "再来一局返回角色选择",
  );

  await sleep(250);
  console.log("");
  if (consoleErrors.length > 0) fail(`console error：${consoleErrors.slice(0, 6).join(" | ")}`);
  else pass("全程无 console error");
  if (networkErrors.length > 0) fail(`网络错误：${networkErrors.slice(0, 8).join(" | ")}`);
  else pass("全程无 404 / 资源加载失败");

  client.ws.close();
  if (failures.length > 0) {
    console.error(`\n${failures.length} 项失败`);
    process.exitCode = 1;
  } else {
    console.log("\n全部通过");
  }
}

await main();
