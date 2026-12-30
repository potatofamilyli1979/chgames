import { CHARACTER_IDS, characterName, isCharacterId, type CharacterId } from "../characters";
import { assetUrl } from "./assetUrl";

export function characterAvatarUrl(id: string | null | undefined): string | null {
  if (!isCharacterId(id)) return null;
  return assetUrl(`avatars/characters/${id}.webp`);
}

export function characterAvatarAlt(id: string): string {
  return `${characterName(id)}头像`;
}

export const CHARACTER_AVATAR_URLS = CHARACTER_IDS.map((id: CharacterId) =>
  assetUrl(`avatars/characters/${id}.webp`),
);
