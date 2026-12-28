import { useState } from "react";
import { characterName } from "../characters";
import { windName } from "../core/tiles";
import { characterAvatarAlt, characterAvatarUrl } from "./characterAvatars";

export function PlayerAvatar({
  characterId,
  name,
  isHuman = false,
  wind,
  active = false,
  size = "md",
  showWind = true,
}: {
  characterId?: string;
  name: string;
  isHuman?: boolean;
  wind: number;
  active?: boolean;
  size?: "sm" | "md" | "lg";
  showWind?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const url = failed ? null : characterAvatarUrl(characterId);
  const label = characterId ? characterAvatarAlt(characterId) : `${name}头像`;
  return (
    <span
      className={`mj-avatar mj-avatar--${size} ${active ? "is-active" : ""} ${
        isHuman ? "is-human" : ""
      }`}
      title={characterId ? `${name} · ${characterName(characterId)}` : name}
    >
      {url ? (
        <img
          src={url}
          alt={label}
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="mj-avatar__fallback" aria-label={label}>
          {isHuman ? "你" : name.slice(0, 1)}
        </span>
      )}
      {showWind && (
        <span
          className={`mj-avatar__wind mj-avatar__wind--${wind}`}
          aria-label={`${windName(wind)}家`}
        >
          {windName(wind)}
        </span>
      )}
    </span>
  );
}
