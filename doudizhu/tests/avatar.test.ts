import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayerAvatar } from "../src/ui/PlayerAvatar";

function renderAvatar(role: "landlord" | "farmer" | null): string {
  return renderToStaticMarkup(createElement(PlayerAvatar, { role }));
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("地主/农民头像", () => {
  it("两张头像 PNG 都存在", () => {
    for (const name of ["landlord.png", "farmer.png"]) {
      const file = resolve(process.cwd(), "public/avatars", name);
      expect(existsSync(file), `缺少 public/avatars/${name}`).toBe(true);
      expect(readFileSync(file).subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    }
  });

  it("地主显示地主头像，农民显示农民头像", () => {
    expect(renderAvatar("landlord")).toContain("avatars/landlord.png");
    expect(renderAvatar("landlord")).toContain("地主头像");
    expect(renderAvatar("farmer")).toContain("avatars/farmer.png");
    expect(renderAvatar("farmer")).toContain("农民头像");
  });

  it("还没确定地主时使用玩家占位头像", () => {
    const html = renderAvatar(null);
    expect(html).toContain("avatars/farmer.png");
    expect(html).toContain("玩家头像");
  });

  it("AI 角色优先显示自己的角色大头像", () => {
    const html = renderToStaticMarkup(
      createElement(PlayerAvatar, { role: "farmer", name: "宋江", size: "lg" }),
    );
    expect(html).toContain("avatars/characters/songjiang.webp");
    expect(html).toContain("avatar--lg");
    expect(html).toContain("avatar--character");
    expect(html).toContain("宋江头像");
  });
});
