#!/usr/bin/env node
/**
 * 旧版：用 DeepSeek TTS 生成人类 tide/stella 固定词语音。
 *
 * 当前人类和全部 AI 角色的固定词已改由 Azure AI Speech 生成；运行本脚本会把
 * public/voice/tide 和 stella 覆盖成旧版“暗潮/海星”音色，仅在需要恢复旧音色时使用。
 * 当前推荐方式见 scripts/generate-azure-character-voices.py。
 *
 * 语音文件只在需要重新生成时才调用 API；游戏运行时只播放本地 WAV，离线可用。
 *
 * 用法：
 *   DEEPSEEK_API_KEY=... node scripts/generate-voice.mjs
 *   node scripts/generate-voice.mjs --voice tide --force
 *
 * 也可以把 key 放进 doudizhu/.env.local（已加入 .gitignore）：
 *   DEEPSEEK_API_KEY=sk-...
 *
 * 音色（DeepSeek 官方）：tide 男声，stella 女声。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { trimWavSilence } from "./wav-trim.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = resolve(SCRIPT_DIR, "..");
const LINES_PATH = resolve(PROJECT_DIR, "src/audio/voice-lines.json");
const OUTPUT_ROOT = resolve(PROJECT_DIR, "public/voice");
const TTS_URL = "https://api.deepseek.com/v1/tools/tts";
const ALLOWED_VOICES = new Set(["tide", "stella"]);
const DEFAULT_VOICES = ["tide", "stella"];

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

function loadEnvFile() {
  for (const name of [".env.local", ".env"]) {
    const file = resolve(PROJECT_DIR, name);
    if (!existsSync(file)) continue;
    for (const sourceLine of readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = sourceLine.trim();
      if (!line || line.startsWith("#")) continue;
      const separator = line.indexOf("=");
      if (separator <= 0) continue;
      const key = line.slice(0, separator).trim();
      let value = line.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  let voices = [...DEFAULT_VOICES];
  let force = false;

  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--force") {
      force = true;
    } else if (arg === "--voice" || arg === "--voices") {
      const value = args[++index];
      if (!value) throw new Error(`${arg} 需要参数，例如 --voice tide`);
      voices = value
        .split(",")
        .map((voice) => voice.trim())
        .filter(Boolean);
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "用法: node scripts/generate-voice.mjs [--voice tide|stella] [--voices tide,stella] [--force]",
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  for (const voice of voices) {
    if (!ALLOWED_VOICES.has(voice)) {
      throw new Error(`不支持的音色: ${voice}（可选 tide、stella）`);
    }
  }
  return { voices, force };
}

async function requestTts(text, voiceId, apiKey) {
  let lastError = null;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(TTS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          voice_id: voiceId,
          format: "wav",
          filter_markdown: false,
        }),
      });

      if (response.ok) {
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length < 100 || bytes.subarray(0, 4).toString("ascii") !== "RIFF") {
          throw new Error(`返回内容不是 WAV（${bytes.length} 字节）`);
        }
        return bytes;
      }

      const detail = (await response.text().catch(() => "")).slice(0, 500);
      const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
      lastError = new Error(`HTTP ${response.status}: ${detail}`);
      if (!retryable || attempt === 4) throw lastError;

      const retryAfter = Number(response.headers.get("retry-after"));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : 1000 * attempt;
      await sleep(waitMs);
    } catch (error) {
      lastError = error;
      if (attempt === 4) throw error;
      await sleep(1000 * attempt);
    }
  }

  throw lastError ?? new Error("TTS 请求失败");
}

async function main() {
  loadEnvFile();
  const { voices, force } = parseArgs();
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error(
      "缺少 DEEPSEEK_API_KEY。请把它写进 doudizhu/.env.local，或在命令行环境变量里设置后再运行。",
    );
  }

  const lines = JSON.parse(readFileSync(LINES_PATH, "utf8"));
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error("src/audio/voice-lines.json 里没有语音条目");
  }

  let generated = 0;
  let skipped = 0;

  for (const voice of voices) {
    const outputDir = resolve(OUTPUT_ROOT, voice);
    mkdirSync(outputDir, { recursive: true });
    console.log(`\n=== ${voice} (${lines.length} 条) ===`);

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (!line || typeof line.id !== "string" || typeof line.text !== "string") {
        throw new Error(`voice-lines.json 第 ${index + 1} 条格式不正确`);
      }
      const output = resolve(outputDir, `${line.id}.wav`);
      if (existsSync(output) && !force) {
        skipped++;
        continue;
      }

      const bytes = trimWavSilence(await requestTts(line.text, voice, apiKey));
      writeFileSync(output, bytes);
      generated++;
      console.log(
        `[${voice}] ${index + 1}/${lines.length} ${line.id} "${line.text}" (${(
          bytes.length / 1024
        ).toFixed(1)} KB)`,
      );
      await sleep(120);
    }
  }

  console.log(
    `\n完成：生成 ${generated} 个，跳过 ${skipped} 个。输出目录：public/voice/`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
