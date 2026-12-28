import type { GameState, Seat } from "../core/types";
import { MeldRow, RiverRow } from "./TileFace";

const RELATION: Record<"top" | "left" | "right", string> = {
  top: "对家",
  left: "上家",
  right: "下家",
};

/**
 * 三家电脑的牌桌区域：手牌立牌、副露和牌河。
 * 具体位置由 CSS 按座位方向决定；头像名牌由 PlayerChip 单独渲染在各桌角。
 */
export function SeatPanel({
  state,
  seat,
  position,
}: {
  state: GameState;
  seat: Seat;
  position: "top" | "left" | "right";
}) {
  const player = state.players[seat];
  const relation = RELATION[position];
  const latestPosition =
    state.lastDiscard?.seat === seat ? position : null;

  return (
    <section
      className={`mj-zone mj-zone--${position}`}
      data-position={position}
      aria-label={`${relation} ${player.name} 的手牌与牌河`}
    >
      <div
        className={`mj-standing-hands mj-standing-hands--${position} ${
          position === "top" && player.hand.length > 11
            ? "mj-standing-hands--crowded"
            : ""
        }`}
        role="img"
        aria-label={`${relation}手牌 ${player.hand.length} 张`}
      >
        {Array.from({ length: player.hand.length }, (_, index) => (
          <span className="mj-standing" key={index} aria-hidden="true" />
        ))}
      </div>
      <MeldRow melds={player.melds} hideConcealed />
      <RiverRow
        tiles={player.discards}
        label={`${player.name} 的牌河`}
        latestPosition={latestPosition}
      />
    </section>
  );
}
