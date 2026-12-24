#!/usr/bin/env node
/**
 * 可选的前端冒烟测试：连接一个已经开启远程调试（CDP）的 Chrome，
 * 在浏览器里把一局斗地主自动点完，最后打印结算弹窗文字。
 *
 * 用法：
 *   google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-ddz ...
 *   pnpm dev
 *   node scripts/e2e-cdp.mjs
 *
 * 仅用 Node 自带的 fetch / WebSocket，不依赖 Playwright。
 */

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const APP_URL_PART = process.env.APP_URL_PART ?? "127.0.0.1:1420";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const targets = await (await fetch(`${CDP_URL}/json`)).json();
const target = targets.find(
  (item) => item.type === "page" && item.url.includes(APP_URL_PART),
);
if (!target) throw new Error(`没有找到包含 ${APP_URL_PART} 的页面，请确认 dev server 和 Chrome 已启动`);

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let nextId = 1;
const pending = new Map();
const pageErrors = [];

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  } else if (message.method === "Runtime.exceptionThrown") {
    pageErrors.push(message.params.exceptionDetails?.text ?? "page exception");
  } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    pageErrors.push(message.params.args?.map((arg) => arg.value ?? arg.description).join(" "));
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
    throw new Error(`页面脚本出错: ${JSON.stringify(response.exceptionDetails)}`);
  }
  return response.result.value;
}

await send("Runtime.enable");
await send("Log.enable");

// 启动时会先加载全部牌面和界面图片；等加载界面消失、牌桌出现后再开始。
for (let attempt = 0; attempt < 600; attempt++) {
  const bootState = await evaluate(`(() => ({
    loading: Boolean(document.querySelector('.loading-overlay')),
    app: Boolean(document.querySelector('.app')),
  }))()`);
  if (!bootState.loading && bootState.app) break;
  await sleep(100);
}

// 如果上次留下了进度，先处理「继续上一局 / 重新开局」提示；然后保证从干净的一局开始。
const bootAction = await evaluate(`(() => {
  const restore = document.querySelector('.restore-modal');
  if (restore) {
    const button = [...restore.querySelectorAll('button')].find((item) => item.textContent.trim() === '重新开局');
    button?.click();
    return 'restore-restart';
  }
  const button = [...document.querySelectorAll('.topbar button')].find((item) => item.textContent.trim() === '重新开局');
  button?.click();
  return button ? 'restart' : null;
})()`);
console.log(`初始化 -> ${bootAction ?? "未找到重新开局按钮"}`);
await sleep(350);

// 发牌动画期间按钮是隐藏的，等它结束再开始操作。
for (let attempt = 0; attempt < 50; attempt++) {
  const dealing = await evaluate(`Boolean(document.querySelector('.app.is-dealing'))`);
  if (!dealing) break;
  await sleep(100);
}

let humanActions = 0;
let lastStatus = "";
const startedAt = Date.now();

while (Date.now() - startedAt < 240_000) {
  const snapshot = await evaluate(`(() => {
    const result = document.querySelector('.result-modal');
    const current = document.querySelector('.human-info.is-current');
    const buttons = [...document.querySelectorAll('.controls button')].map((button) => ({
      text: button.textContent.trim(),
      disabled: button.disabled,
    }));
    return {
      done: Boolean(result),
      resultText: result ? result.innerText : '',
      humanTurn: Boolean(current),
      bidding: Boolean(document.querySelector('.bidding-center')),
      doubling: Boolean(document.querySelector('.doubling-center')),
      dealing: Boolean(document.querySelector('.app.is-dealing')),
      playFlying: Boolean(document.querySelector('.app.is-play-flying')),
      restorePrompt: Boolean(document.querySelector('.restore-modal')),
      status: document.querySelector('.turn-status')?.textContent ?? '',
      feedback: document.querySelector('.feedback')?.textContent ?? '',
      buttons,
    };
  })()`);

  if (snapshot.done) {
    console.log("=== 结算弹窗 ===");
    console.log(snapshot.resultText);
    if (pageErrors.length > 0) {
      console.error("=== 页面错误 ===");
      console.error(pageErrors.join("\n"));
    } else {
      console.log("页面无 console error");
    }
    console.log(`人类玩家动作次数: ${humanActions}`);
    socket.close();
    process.exit(pageErrors.length > 0 ? 1 : 0);
  }

  if (snapshot.status && snapshot.status !== lastStatus) {
    console.log(`[状态] ${snapshot.status} | ${snapshot.feedback}`);
    lastStatus = snapshot.status;
  }

  if (snapshot.dealing) {
    await sleep(150);
    continue;
  }

  if (snapshot.playFlying) {
    await sleep(100);
    continue;
  }

  if (snapshot.restorePrompt) {
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('.restore-modal button')]
        .find((item) => item.textContent.trim() === '继续上一局');
      button?.click();
      return Boolean(button);
    })()`);
    await sleep(200);
    continue;
  }

  if (snapshot.humanTurn) {
    if (snapshot.bidding) {
      const chosen = await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('.controls button')];
        const three = buttons.find((button) => button.textContent.trim() === '叫 3 分' && !button.disabled);
        const bids = buttons
          .filter((button) => /^叫 \\d 分$/.test(button.textContent.trim()) && !button.disabled)
          .sort((a, b) => b.textContent.localeCompare(a.textContent));
        const pass = buttons.find((button) => button.textContent.trim() === '不叫' && !button.disabled);
        const target = three ?? bids[0] ?? pass;
        target?.click();
        return target?.textContent.trim() ?? null;
      })()`);
      console.log(`叫分 -> ${chosen}`);
    } else if (snapshot.doubling) {
      const chosen = await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('.controls button')];
        const double = buttons.find((button) => button.textContent.trim() === '加倍' && !button.disabled);
        const noDouble = buttons.find((button) => button.textContent.trim() === '不加倍' && !button.disabled);
        const target = double ?? noDouble;
        target?.click();
        return target?.textContent.trim() ?? null;
      })()`);
      console.log(`加倍选择 -> ${chosen}`);
    } else {
      const hintEnabled = snapshot.buttons.some(
        (button) => button.text === "提示" && !button.disabled,
      );
      if (hintEnabled) {
        await evaluate(`(() => {
          const button = [...document.querySelectorAll('.controls button')].find((item) => item.textContent.trim() === '提示');
          button?.click();
          return true;
        })()`);
        await sleep(60);
        const played = await evaluate(`(() => {
          const button = [...document.querySelectorAll('.controls button')].find((item) => item.textContent.trim() === '出牌');
          if (button && !button.disabled) {
            button.click();
            return document.querySelector('.feedback')?.textContent ?? '';
          }
          return null;
        })()`);
        console.log(`出牌 -> ${played}`);
      } else {
        const passed = await evaluate(`(() => {
          const button = [...document.querySelectorAll('.controls button')].find((item) => item.textContent.trim() === '不出');
          if (button && !button.disabled) {
            button.click();
            return true;
          }
          return false;
        })()`);
        console.log(passed ? "不出" : "无可用动作");
      }
    }
    humanActions++;
  }

  await sleep(350);
}

console.error("超时：240 秒内没有结束对局");
if (pageErrors.length > 0) console.error(pageErrors.join("\n"));
socket.close();
process.exit(1);
