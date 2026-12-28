import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function read(file: string): string {
  return readFileSync(resolve(process.cwd(), file), "utf8");
}

describe("音频资源", () => {
  it("包含由静弈.wav 压缩出的循环背景音乐", () => {
    const file = "public/audio/jingyi.mp3";
    expect(existsSync(resolve(process.cwd(), file))).toBe(true);
    expect(statSync(resolve(process.cwd(), file)).size).toBeGreaterThan(500_000);
    const audio = read("src/audio/audio.ts");
    expect(audio).toContain("audio/jingyi.mp3");
    expect(audio).toContain("audio.loop = true");
    expect(audio).toContain("playMoveSound");
    expect(audio).toContain("AudioContext");
    expect(audio).toContain('data-xiangqi-music');
  });

  it("App 在走子时播放音效并在棋局变化时保存进度", () => {
    const app = read("src/App.tsx");
    expect(app).toContain("xiangqiAudio.playMoveSound()");
    expect(app).toContain("xiangqiAudio.setSettings(audioSettings)");
    expect(app).toContain("saveGame(game, mode, difficulty)");
    expect(app).toContain("loadSavedGame");
    expect(app).toContain("saveAudioSettings");
  });

  it("桌面端通过 Blob URL 播放内置背景音乐", () => {
    const audio = read("src/audio/audio.ts");
    expect(audio).toContain("isTauriRuntime");
    expect(audio).toContain("fetch(directUrl)");
    expect(audio).toContain("URL.createObjectURL(blob)");
    const runtime = read("src/runtime.ts");
    expect(runtime).toContain('window.location.protocol === "tauri:"');
    expect(runtime).toContain("__TAURI_INTERNALS__");
    const app = read("src/App.tsx");
    expect(app).toContain('from "./runtime"');
  });
});
