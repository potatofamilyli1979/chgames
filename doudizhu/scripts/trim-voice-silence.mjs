#!/usr/bin/env node
/**
 * 批量裁掉 public/voice 下固定词语音的首尾静音。
 *
 * 用法：
 *   node scripts/trim-voice-silence.mjs
 *   node scripts/trim-voice-silence.mjs songjiang likui   # 只处理指定角色目录
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { trimWavSilence, wavSilenceStats } from "./wav-trim.mjs";

const SCRIPT_DIR = fileURLToPath(new URL(".", import.meta.url));
const PROJECT_DIR = resolve(SCRIPT_DIR, "..");
const VOICE_ROOT = resolve(PROJECT_DIR, "public/voice");
const requested = new Set(
  process.argv.slice(2)
    .flatMap((argument) => argument.split(","))
    .map((name) => name.trim())
    .filter(Boolean),
);

let files = 0;
let changed = 0;
let beforeMs = 0;
let afterMs = 0;

for (const voice of readdirSync(VOICE_ROOT, { withFileTypes: true })) {
  if (!voice.isDirectory()) continue;
  if (requested.size > 0 && !requested.has(voice.name)) continue;
  const voiceDir = resolve(VOICE_ROOT, voice.name);
  for (const entry of readdirSync(voiceDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".wav")) continue;
    const file = resolve(voiceDir, entry.name);
    const input = readFileSync(file);
    const before = wavSilenceStats(input);
    const output = trimWavSilence(input);
    const after = wavSilenceStats(output);
    files++;
    beforeMs += before.durationMs;
    afterMs += after.durationMs;
    if (before.durationMs !== after.durationMs) {
      writeFileSync(file, output);
      changed++;
    }
  }
}

console.log(
  `处理 ${files} 个语音文件，裁剪 ${changed} 个；总时长 ${(beforeMs / 1000).toFixed(
    2,
  )}s -> ${(afterMs / 1000).toFixed(2)}s`,
);
