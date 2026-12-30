#!/usr/bin/env node
/**
 * 开发用：连接 9222 的 headless Chrome，切多个视口截取角色选择与对局画面。
 * 用法：node scripts/dev-viewport-shots.mjs [outputDir]
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const CDP = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:1450/";
const OUT = resolve(process.argv[2] ?? "docs/viewport-shots");

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

async function getPageTarget() {
  const response = await fetch(`${CDP}/json`);
  const targets = await response.json();
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("no page target");
  return page.webSocketDebuggerUrl;
}

class Client {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(JSON.stringify(message.error)));
      else pending.resolve(message.result);
    });
  }
  async open() {
    await new Promise((resolveOpen, reject) => {
      this.ws.addEventListener("open", resolveOpen, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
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
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result?.value;
  }
}

async function waitFor(client, selector, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const found = await client.eval(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
    if (found) return;
    await sleep(120);
  }
  throw new Error(`timeout waiting for ${selector}`);
}

async function setViewport(client, width, height) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(260);
}

async function shot(client, name) {
  const result = await client.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  const target = resolve(OUT, `${name}.png`);
  await writeFile(target, Buffer.from(result.data, "base64"));
  console.log("shot", target);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const client = new Client(await getPageTarget());
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");

  await setViewport(client, 1280, 800);
  await client.send("Page.navigate", { url: BASE });
  await sleep(500);
  await client.eval("localStorage.clear()");
  await client.send("Page.navigate", { url: BASE });
  await waitFor(client, '[data-testid="character-select"]');
  await sleep(500);
  for (const [width, height] of [
    [1280, 800],
    [768, 1024],
    [390, 844],
    [360, 640],
    [320, 568],
    [568, 320],
    [844, 390],
  ]) {
    await setViewport(client, width, height);
    await sleep(220);
    await shot(client, `select-${width}x${height}`);
  }

  await setViewport(client, 1280, 800);
  await client.eval(`document.querySelector('[data-action="start-game"]')?.click()`);
  await waitFor(client, '[data-testid="game-screen"]');
  await sleep(700);
  for (const [width, height] of [
    [1280, 800],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [360, 640],
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390],
  ]) {
    await setViewport(client, width, height);
    await sleep(220);
    await shot(client, `game-${width}x${height}`);
  }
  await client.ws.close();
}

await main();
