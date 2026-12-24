import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DOUBLE_VOICE_ID,
  NO_DOUBLE_VOICE_ID,
  PASS_VOICE_ID,
  RANK_VOICE_IDS,
  voiceClipsForPattern,
} from "../src/audio/voice";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c } from "./helpers";
import { wavSilenceStats } from "../scripts/wav-trim.mjs";

const lines = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/audio/voice-lines.json"), "utf8"),
) as Array<{ id: string; text: string }>;
const MANIFEST_IDS = new Set(lines.map((line) => line.id));

function clipFor(cards: number[]): string[] {
  const pattern = parsePattern(cards);
  if (!pattern) throw new Error(`测试牌型不合法: ${cards.join(",")}`);
  return voiceClipsForPattern(pattern);
}

describe("固定词语音映射", () => {
  it("语音清单里的 id 唯一，文本非空", () => {
    expect(MANIFEST_IDS.size).toBe(lines.length);
    for (const line of lines) {
      expect(line.id).toBeTruthy();
      expect(line.text.trim()).not.toBe("");
    }
  });

  it("所有点数都有对应的语音片段", () => {
    for (const id of RANK_VOICE_IDS) expect(MANIFEST_IDS.has(id)).toBe(true);
    expect(MANIFEST_IDS.has(PASS_VOICE_ID)).toBe(true);
    expect(MANIFEST_IDS.has(DOUBLE_VOICE_ID)).toBe(true);
    expect(MANIFEST_IDS.has(NO_DOUBLE_VOICE_ID)).toBe(true);
  });

  it("单词、对子、三张会按点数拼接", () => {
    expect(clipFor(c(0))).toEqual(["rank_3"]);
    expect(clipFor(c(4, 4))).toEqual(["prefix_pair", "rank_7"]);
    expect(clipFor(c(5, 5, 5))).toEqual(["prefix_triple", "rank_8"]);
    expect(clipFor(c(12))).toEqual(["rank_2"]);
    expect(clipFor(c(13))).toEqual(["rank_small_joker"]);
    expect(clipFor(c(14))).toEqual(["rank_big_joker"]);
  });

  it("组合牌型使用整词语音", () => {
    expect(clipFor(c(6, 6, 6, 0))).toEqual(["pattern_triple1"]);
    expect(clipFor(c(7, 7, 7, 9, 9))).toEqual(["pattern_triple2"]);
    expect(clipFor(c(0, 1, 2, 3, 4))).toEqual(["pattern_straight"]);
    expect(clipFor(c(0, 0, 1, 1, 2, 2))).toEqual(["pattern_pair_straight"]);
    expect(clipFor(c(1, 1, 1, 2, 2, 2))).toEqual(["pattern_plane"]);
    expect(clipFor(c(1, 1, 1, 2, 2, 2, 3, 4))).toEqual(["pattern_plane_wings"]);
    expect(clipFor(c(1, 1, 1, 2, 2, 2, 3, 3, 4, 4))).toEqual(["pattern_plane_wings"]);
    expect(clipFor(c(2, 2, 2, 2, 0, 1))).toEqual(["pattern_four1"]);
    expect(clipFor(c(2, 2, 2, 2, 3, 3, 4, 4))).toEqual(["pattern_four2"]);
    expect(clipFor(c(3, 3, 3, 3))).toEqual(["pattern_bomb"]);
    expect(clipFor(c(13, 14))).toEqual(["pattern_rocket"]);
  });

  it("映射出的所有语音 id 都在清单中", () => {
    const samples: number[][] = [
      c(0),
      c(0, 0),
      c(0, 0, 0),
      c(0, 0, 0, 1),
      c(0, 0, 0, 1, 1),
      c(0, 1, 2, 3, 4),
      c(0, 0, 1, 1, 2, 2),
      c(0, 0, 0, 1, 1, 1),
      c(0, 0, 0, 1, 1, 1, 2, 3),
      c(0, 0, 0, 0, 1, 2),
      c(0, 0, 0, 0, 1, 1, 2, 2),
      c(1, 1, 1, 1),
      c(13, 14),
    ];
    for (const cards of samples) {
      for (const clip of clipFor(cards)) expect(MANIFEST_IDS.has(clip)).toBe(true);
    }
  });

  it("语音片段已裁掉首尾静音，拼接时不会出现长停顿", () => {
    for (const voice of ["tide", "stella"] as const) {
      for (const line of lines) {
        const file = resolve(process.cwd(), "public/voice", voice, `${line.id}.wav`);
        const stats = wavSilenceStats(readFileSync(file));
        expect(stats.hasSpeech, `${voice}/${line.id} 没有检测到语音`).toBe(true);
        expect(stats.leadingMs, `${voice}/${line.id} 首部静音过长`).toBeLessThan(60);
        expect(stats.trailingMs, `${voice}/${line.id} 尾部静音过长`).toBeLessThan(60);
      }
    }
  });

  it("“对”前缀后接点数时没有明显停顿", () => {
    for (const voice of ["tide", "stella"] as const) {
      const prefix = wavSilenceStats(
        readFileSync(resolve(process.cwd(), "public/voice", voice, "prefix_pair.wav")),
      );
      for (const rankId of RANK_VOICE_IDS) {
        const rank = wavSilenceStats(
          readFileSync(resolve(process.cwd(), "public/voice", voice, `${rankId}.wav`)),
        );
        expect(
          prefix.trailingMs + rank.leadingMs,
          `${voice}: “对” + ${rankId} 的静音间隔`,
        ).toBeLessThan(80);
      }
    }
  });

  it("男女声音频文件都已生成且是合法 WAV", () => {
    for (const voice of ["tide", "stella"] as const) {
      for (const line of lines) {
        const file = resolve(process.cwd(), "public/voice", voice, `${line.id}.wav`);
        expect(existsSync(file), `缺少 ${voice}/${line.id}.wav`).toBe(true);
        const header = readFileSync(file).subarray(0, 4).toString("ascii");
        expect(header).toBe("RIFF");
      }
    }
  });
});

describe("音效与背景音乐资源", () => {
  it("发牌、特殊牌型、加倍和结果音效文件都存在", () => {
    const files = [
      "deal.wav",
      "play.wav",
      "pass.wav",
      "bid.wav",
      "bomb.wav",
      "rocket.wav",
      "straight.wav",
      "chain.wav",
      "plane.wav",
      "triple.wav",
      "four.wav",
      "double.wav",
      "no_double.wav",
      "win.wav",
      "lose.wav",
    ];
    for (const name of files) {
      const file = resolve(process.cwd(), "public/audio", name);
      expect(existsSync(file), `缺少 public/audio/${name}`).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString("ascii")).toBe("RIFF");
    }
  });

  it("背景音乐已压缩为 MP3，不再发布大体积 WAV", () => {
    const file = resolve(process.cwd(), "public/audio/bgm.mp3");
    expect(existsSync(file), "缺少 public/audio/bgm.mp3").toBe(true);
    const bytes = readFileSync(file);
    expect(bytes.length).toBeLessThan(1024 * 1024);
    expect(bytes.subarray(0, 3).toString("ascii")).toBe("ID3");
    expect(existsSync(resolve(process.cwd(), "public/audio/bgm.wav"))).toBe(false);
  });
});
