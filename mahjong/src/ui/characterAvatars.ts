import { CHARACTER_IDS, characterName, isCharacterId, type CharacterId } from "../characters";

const ASSET_BASE = import.meta.env.BASE_URL || "/";
// 头像 URL 带版本参数，避免浏览器沿用旧图片缓存（15 人 Q 版头肩头像替换旧版后使用）。
const AVATAR_ASSET_VERSION = "2";

function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}

function avatarUrl(id: string): string {
  return `${assetUrl(`avatars/characters/${id}.webp`)}?v=${AVATAR_ASSET_VERSION}`;
}

export function characterAvatarUrl(id: string | null | undefined): string | null {
  if (!isCharacterId(id)) return null;
  return avatarUrl(id);
}

export function characterAvatarAlt(id: string): string {
  return `${characterName(id)}头像`;
}

export const CHARACTER_AVATAR_URLS = CHARACTER_IDS.map(
  (id: CharacterId) => avatarUrl(id),
);
