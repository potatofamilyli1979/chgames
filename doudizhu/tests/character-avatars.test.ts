import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { WATER_MARGIN_NAMES } from "../src/characters";
import {
  CHARACTER_AVATAR_URLS,
  characterAvatarUrl,
} from "../src/ui/characterAvatars";

describe("角色头像资源", () => {
  it("15 位角色都有唯一头像并在运行时目录中存在 WebP 文件", () => {
    expect(CHARACTER_AVATAR_URLS).toHaveLength(15);
    expect(new Set(CHARACTER_AVATAR_URLS).size).toBe(15);
    for (const name of WATER_MARGIN_NAMES) {
      const url = characterAvatarUrl(name);
      expect(url, name).toBeTruthy();
      const file = resolve(process.cwd(), "public", url!.replace(/^\/+/, ""));
      expect(existsSync(file), `${name} 缺少头像 ${url}`).toBe(true);
      expect(readFileSync(file).subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
    expect(characterAvatarUrl("不存在的人")).toBeNull();
  });
});
