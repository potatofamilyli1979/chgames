import { characterAvatarUrl } from "./characterAvatars";

const AVATAR_BASE = `${import.meta.env.BASE_URL || "/"}avatars/`;

export type PlayerRole = "landlord" | "farmer" | null;

interface PlayerAvatarProps {
  role: PlayerRole;
  /** AI 角色名；有角色头像时优先显示角色头像，否则回退到地主/农民头像。 */
  name?: string;
  size?: "md" | "sm" | "lg";
}

/** 两个 AI 角色按名字显示各自的大头像；人类玩家继续使用地主/农民头像。 */
export function PlayerAvatar({ role, name, size = "md" }: PlayerAvatarProps) {
  const kind = role === "landlord" ? "landlord" : "farmer";
  const roleUrl = `${AVATAR_BASE}${kind}.png`;
  const characterUrl = name ? characterAvatarUrl(name) : null;
  const label =
    characterUrl && name
      ? `${name}头像`
      : role === "landlord"
        ? "地主头像"
        : role === "farmer"
          ? "农民头像"
          : "玩家头像";
  const classes = [
    "avatar",
    size === "md" ? "" : `avatar--${size}`,
    characterUrl ? "avatar--character" : "",
    role ? `avatar--${role}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const fallbackToRole = (image: HTMLImageElement): void => {
    if (image.dataset.fallback === "1") return;
    image.dataset.fallback = "1";
    image.src = roleUrl;
  };

  return (
    <span className={classes}>
      <img
        src={characterUrl ?? roleUrl}
        alt={label}
        draggable={false}
        onError={(event) => fallbackToRole(event.currentTarget)}
      />
    </span>
  );
}
