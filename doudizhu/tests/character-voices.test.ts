import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { WATER_MARGIN_NAMES, characterAssetId } from "../src/characters";
import { wavSilenceStats } from "../scripts/wav-trim.mjs";

const lines = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/audio/voice-lines.json"), "utf8"),
) as Array<{ id: string; text: string }>;
const clipIds = new Set(lines.map((line) => line.id));

describe("角色专属牌桌语音资源", () => {
  it("15 位角色各有完整的 42 条 WAV 语音", () => {
    for (const name of WATER_MARGIN_NAMES) {
      const id = characterAssetId(name);
      expect(id, name).toBeTruthy();
      const dir = resolve(process.cwd(), "public/voice", id!);
      expect(existsSync(dir), `${name} 缺少语音目录`).toBe(true);
      const wavs = readdirSync(dir).filter((file) => file.endsWith(".wav"));
      expect(wavs).toHaveLength(42);
      expect(new Set(wavs.map((file) => file.replace(/\.wav$/, "")))).toEqual(clipIds);
    }
  });

  it("角色语音是 16k 单声道 16bit，并且首尾静音已裁短", () => {
    for (const name of WATER_MARGIN_NAMES) {
      const id = characterAssetId(name)!;
      for (const line of lines) {
        const file = resolve(process.cwd(), "public/voice", id, `${line.id}.wav`);
        const bytes = readFileSync(file);
        expect(bytes.subarray(0, 4).toString("ascii"), file).toBe("RIFF");
        expect(bytes.subarray(8, 12).toString("ascii"), file).toBe("WAVE");
        expect(bytes.readUInt16LE(22), `${file} 声道数`).toBe(1);
        expect(bytes.readUInt32LE(24), `${file} 采样率`).toBe(16000);
        expect(bytes.readUInt16LE(34), `${file} 位深`).toBe(16);
        const stats = wavSilenceStats(bytes);
        expect(stats.hasSpeech, `${file} 没有检测到语音`).toBe(true);
        expect(stats.leadingMs, `${file} 首部静音过长`).toBeLessThan(60);
        expect(stats.trailingMs, `${file} 尾部静音过长`).toBeLessThan(60);
      }
    }
  });
});
