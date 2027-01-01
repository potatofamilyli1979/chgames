#!/usr/bin/env node
/**
 * 从随包保留的上游素材重新生成 Rapfi 的 classical-only 运行时（离线、可复现）。
 *
 * 输入（source/）：
 *   rapfi-single-simd128.original.js  brianhliou/rapfi-wasm v0.1.0 的 Emscripten loader
 *   gomocalc-classical260809.toml     rapfi-networks 的 classical 配置
 *   model260809.bin                   rapfi-networks 的 classical 权重（CC0）
 * 输出（上一级目录）：
 *   rapfi-single-simd128.js           只预载 /config.toml 与 /model260809.bin
 *   rapfi-single-simd128.data         上面两个文件的串联
 *
 * 配置只改三项：坐标不翻转（Piskvork 约定）、静默 MESSAGE、8MB 置换表。
 * 用法：pnpm package:engine 或 node public/engine/rapfi/source/package-classical.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "..");

const EXPECTED = {
  "rapfi-single-simd128.original.js":
    "d0987108ee8cb1133b9624a789130fddb5f9ff0747dca9ee8a2b027985986592",
  "gomocalc-classical260809.toml":
    "97104e1413472c0d5e0224e729515344bdb5e4a71383117234180bef7781cc6c",
  "model260809.bin": "8d4f518c58f9c7abe017de383a87d2d7506c62936ea5188004b7eb1780b99393",
};

const sha = (data) => createHash("sha256").update(data).digest("hex");

function readSource(name) {
  const data = readFileSync(resolve(here, name));
  const actual = sha(data);
  if (actual !== EXPECTED[name]) {
    throw new Error(`${name} 的 SHA-256 不符：期望 ${EXPECTED[name]}，实际 ${actual}`);
  }
  return data;
}

const originalJs = readSource("rapfi-single-simd128.original.js").toString("utf8");
const upstreamConfig = readSource("gomocalc-classical260809.toml").toString("utf8");
const model = readSource("model260809.bin");

const config = upstreamConfig
  .replace('coord_conversion_mode = "X_flipY"', 'coord_conversion_mode = "none"')
  .replace('message_mode = "normal"', 'message_mode = "none"')
  .replace("default_tt_size_kb = 32768", "default_tt_size_kb = 8192");

for (const check of [
  ['coord_conversion_mode = "none"', "坐标模式"],
  ['message_mode = "none"', "消息模式"],
  ["default_tt_size_kb = 8192", "置换表大小"],
]) {
  if (!config.includes(check[0])) {
    throw new Error(`配置替换失败：缺少 ${check[1]}（${check[0]}）`);
  }
}

const configBytes = Buffer.from(config, "utf8");
const data = Buffer.concat([configBytes, model]);
const size = data.length;

const marker = "remote_package_size:";
const markerAt = originalJs.indexOf(marker);
if (markerAt < 0) throw new Error("找不到 Emscripten 预载元数据");
const filesStart = originalJs.lastIndexOf("files:[", markerAt);
if (filesStart < 0) throw new Error("找不到 files:[] 预载列表");
const valueStart = markerAt + marker.length;
let valueEnd = valueStart;
while (valueEnd < originalJs.length && /\d/.test(originalJs[valueEnd])) valueEnd += 1;
if (valueEnd === valueStart) throw new Error("找不到 remote_package_size 数值");

const metadata =
  `files:[{filename:"/config.toml",start:0,end:${configBytes.length}},` +
  `{filename:"/model260809.bin",start:${configBytes.length},end:${size}}],` +
  `remote_package_size:${size}`;

const patchedJs = originalJs.slice(0, filesStart) + metadata + originalJs.slice(valueEnd);
if (patchedJs.split("remote_package_size:").length !== 2) {
  throw new Error("补丁后应恰好保留一个 remote_package_size");
}

const jsPath = resolve(outDir, "rapfi-single-simd128.js");
const dataPath = resolve(outDir, "rapfi-single-simd128.data");
writeFileSync(jsPath, patchedJs);
writeFileSync(dataPath, data);

const EXPECTED_OUTPUT = {
  js: "0620a84315e36ab6c7b72cfa78118a294ca4abb14f7b7c68671ce7ba9eabc86f",
  data: "e8bda0c7d83ddc7ba9b45c168da897a60bb7752aa68b2fab13d2c350000ed60c",
};
const actualJs = sha(Buffer.from(patchedJs, "utf8"));
const actualData = sha(data);
if (actualJs !== EXPECTED_OUTPUT.js || actualData !== EXPECTED_OUTPUT.data) {
  throw new Error(
    `生成结果与记录的 SHA-256 不符：js ${actualJs}，data ${actualData}`,
  );
}

const results = [
  ["config.toml（已应用三项修改）", null, configBytes],
  ["model260809.bin", null, model],
  ["rapfi-single-simd128.js", null, Buffer.from(patchedJs, "utf8")],
  ["rapfi-single-simd128.data", null, data],
];
console.log(`配置 ${configBytes.length} 字节，权重 ${model.length} 字节，` + `数据文件 ${size} 字节`);
for (const [name, _unused, bytes] of results) {
  console.log(`${name}: ${bytes ? bytes.length : 0} 字节  SHA-256 ${sha(bytes)}`);
}
