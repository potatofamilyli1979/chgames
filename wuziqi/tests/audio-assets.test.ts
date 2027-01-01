import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string): Buffer {
  return readFileSync(resolve(process.cwd(), rel));
}
function text(rel: string): string {
  return read(rel).toString("utf8");
}

describe("背景音乐《晴窗闲弈》与棋声资源", () => {
  it("WAV 已压成约 1MB 的循环 MP3，公开目录里没有 WAV", () => {
    const path = resolve(process.cwd(), "public/audio/bgm.mp3");
    expect(existsSync(path)).toBe(true);
    const size = statSync(path).size;
    expect(size).toBe(960_932);
    expect(size).toBeGreaterThan(800_000);
    expect(size).toBeLessThan(1_200_000);
    expect(
      createHash("sha256").update(read("public/audio/bgm.mp3")).digest("hex"),
    ).toBe("ee2f9055d60bb35c8f9356da784056760f3715bee6a1138cce32f161a5243b20");
    const bytes = read("public/audio/bgm.mp3");
    expect(bytes.subarray(0, 3).toString("latin1") === "ID3" || bytes[0] === 0xff).toBe(true);
    const wavs = readdirSync(resolve(process.cwd(), "public/audio")).filter((name) =>
      name.toLowerCase().endsWith(".wav"),
    );
    expect(wavs).toEqual([]);
  });

  it("音频实现使用本地 BGM、Tauri Blob 兜底与首次用户手势", () => {
    const audio = text("src/audio/audio.ts");
    expect(audio).toContain("bgm.mp3");
    expect(audio).toContain("晴窗闲弈");
    expect(audio).toContain("isTauriRuntime");
    expect(audio).toContain("URL.createObjectURL");
    expect(audio).toContain("pointerdown");
    expect(audio).toContain("keydown");
    expect(audio).toContain("touchstart");
    expect(audio).toContain("audio.loop = true");
    expect(audio).toContain("loadAudioSettings");
    expect(audio).toContain("play(kind");
    expect(audio).toContain('data-wuziqi-music');
    expect(audio).not.toContain("松间弈.wav");
    expect(audio).not.toContain("静弈");
    expect(audio).not.toContain("松间弈》60");
  });

  it("落子/五连/终局用 Web Audio 合成，不引用外部音效", () => {
    const audio = text("src/audio/audio.ts");
    expect(audio).toContain("AudioContext");
    for (const kind of ['"place"', '"win"', '"end"']) {
      expect(audio).toContain(kind);
    }
    expect(audio).toContain('kind === "win"');
    expect(audio).not.toMatch(/https?:\/\/[^"']+\.(?:mp3|wav)/i);
  });

  it("音效与音乐开关分别存放在 wuziqi:audio:v1", () => {
    const settings = text("src/audio/settings.ts");
    expect(settings).toContain("wuziqi:audio:v1");
    expect(settings).toMatch(/music:\s*true/);
    expect(settings).toMatch(/sfx:\s*true/);
    expect(settings).not.toContain("weiqi:audio");
  });

  it("图标与 favicon 使用五子棋插画", () => {
    expect(existsSync(resolve(process.cwd(), "docs/icon-source.png"))).toBe(true);
    expect(existsSync(resolve(process.cwd(), "public/favicon.png"))).toBe(true);
    expect(statSync(resolve(process.cwd(), "docs/icon-source.png")).size).toBeGreaterThan(500_000);
    expect(statSync(resolve(process.cwd(), "public/favicon.png")).size).toBeGreaterThan(10_000);
  });
});
