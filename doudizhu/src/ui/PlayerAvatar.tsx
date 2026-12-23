const AVATAR_BASE = `${import.meta.env.BASE_URL || "/"}avatars/`;

export type PlayerRole = "landlord" | "farmer" | null;

interface PlayerAvatarProps {
  role: PlayerRole;
  size?: "md" | "sm";
}

/** 只有两种头像：地主和农民。订地主之前先显示农民头像。 */
export function PlayerAvatar({ role, size = "md" }: PlayerAvatarProps) {
  const kind = role === "landlord" ? "landlord" : "farmer";
  const label =
    role === "landlord" ? "地主头像" : role === "farmer" ? "农民头像" : "玩家头像";
  return (
    <span className={`avatar avatar--${size}`}>
      <img src={`${AVATAR_BASE}${kind}.png`} alt={label} draggable={false} />
    </span>
  );
}
