import { WATER_MARGIN_NAMES, characterAssetId } from "../characters";

const ASSET_BASE = import.meta.env.BASE_URL || "/";

function assetUrl(path: string): string {
  const base = ASSET_BASE.endsWith("/") ? ASSET_BASE : `${ASSET_BASE}/`;
  return `${base}${path.replace(/^\/+/, "")}`;
}

export function characterAvatarUrl(name: string): string | null {
  const file = characterAssetId(name);
  return file ? assetUrl(`avatars/characters/${file}.webp`) : null;
}

export const CHARACTER_AVATAR_URLS: readonly string[] = WATER_MARGIN_NAMES.map(
  (name) => characterAvatarUrl(name)!,
);
