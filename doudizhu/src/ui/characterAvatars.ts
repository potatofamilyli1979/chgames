import { WATER_MARGIN_NAMES, characterAssetId } from "../characters";

const ASSET_BASE = import.meta.env.BASE_URL || "/";
// 头像 URL 带版本参数，避免浏览器沿用旧图片缓存（15 人 Q 版头肩头像替换旧版后使用）。
const AVATAR_ASSET_VERSION = "2";

function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}

export function characterAvatarUrl(name: string): string | null {
  const file = characterAssetId(name);
  return file
    ? `${assetUrl(`avatars/characters/${file}.webp`)}?v=${AVATAR_ASSET_VERSION}`
    : null;
}

export const CHARACTER_AVATAR_URLS: readonly string[] = WATER_MARGIN_NAMES.map(
  (name) => characterAvatarUrl(name)!,
);
