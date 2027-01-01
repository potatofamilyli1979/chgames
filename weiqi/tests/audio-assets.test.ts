import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("背景音乐与棋声资源", () => {
  it("《松间弈》已压成约 1MB 的循环 MP3，公开目录里没有 WAV", () => {
    const path = resolve(process.cwd(), "public/audio/bgm.mp3");
    expect(existsSync(path)).toBe(true);
    const size = statSync(path).size;
    expect(size).toBeGreaterThan(800_000);
    expect(size).toBeLessThan(1_200_000);
    const bytes = readFileSync(path).subarray(0, 3).toString("latin1");
    expect(bytes === "ID3" || readFileSync(path)[0] === 0xff).toBe(true);
    const wavs = readdirSync(resolve(process.cwd(), "public/audio")).filter((name) =>
      name.toLowerCase().endsWith(".wav"),
    );
    expect(wavs).toEqual([]);
  });

  it("音频实现使用本地 BGM、Tauri Blob 兜底与首次用户手势", () => {
    const audio = read("src/audio/audio.ts");
    expect(audio).toContain("bgm.mp3");
    expect(audio).toContain("isTauriRuntime");
    expect(audio).toContain("URL.createObjectURL");
    expect(audio).toContain("pointerdown");
    expect(audio).toContain("keydown");
    expect(audio).toContain("touchstart");
    expect(audio).toContain("audio.loop = true");
    expect(audio).toContain("loadAudioSettings");
    expect(audio).toContain("play(kind");
    expect(audio).not.toContain("松间弈.wav");
    expect(audio).not.toContain("静弈");
  });

  it("落子/提子/停一手/终局用 Web Audio 合成，不引用外部音效", () => {
    const audio = read("src/audio/audio.ts");
    expect(audio).toContain("AudioContext");
    for (const kind of ['"place"', '"capture"', '"pass"', '"end"']) {
      expect(audio).toContain(kind);
    }
    expect(audio).not.toMatch(/https?:\/\/[^"']+\.(?:mp3|wav)/i);
  });

  it("音效与音乐开关分别存放在 weiqi:audio:v1", () => {
    const settings = read("src/audio/settings.ts");
    expect(settings).toContain("weiqi:audio:v1");
    expect(settings).toMatch(/music:\s*true/);
    expect(settings).toMatch(/sfx:\s*true/);
  });
});
