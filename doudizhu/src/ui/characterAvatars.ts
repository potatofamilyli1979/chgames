import { WATER_MARGIN_NAMES } from "../characters";

const CHARACTER_AVATAR_FILES: Record<(typeof WATER_MARGIN_NAMES)[number], string> = {
  宋江: "songjiang",
  李逵: "likui",
  武松: "wusong",
  林冲: "linchong",
  鲁智深: "luzhishen",
  时迁: "shiqian",
  吴用: "wuyong",
  武大郎: "wudalang",
  孙二娘: "sunerniang",
  扈三娘: "husanniang",
  潘金莲: "panjinlian",
  王婆: "wangpo",
  顾大嫂: "gudasao",
  阎婆惜: "yanpoxi",
  李师师: "lishishi",
};

const ASSET_BASE = import.meta.env.BASE_URL || "/";

function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}

export function characterAvatarUrl(name: string): string | null {
  const file = (CHARACTER_AVATAR_FILES as Record<string, string>)[name];
  return file ? assetUrl(`avatars/characters/${file}.webp`) : null;
}

export const CHARACTER_AVATAR_URLS: readonly string[] = WATER_MARGIN_NAMES.map(
  (name) => characterAvatarUrl(name)!,
);
