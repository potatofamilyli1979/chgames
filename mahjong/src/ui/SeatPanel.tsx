import { seatWind } from "../core/tiles";
import type { GameState, Seat } from "../core/types";
import { MeldRow, RiverRow, TileVisual } from "./TileFace";
import { PlayerAvatar } from "./PlayerAvatar";

const RELATION: Record<"top" | "left" | "right", string> = {
  top: "对家",
  left: "上家",
  right: "下家",
};

/** 牌桌三方的座位面板：头像、手牌、副露和各自方向的牌河。 */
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
  const active = state.phase === "discard" && state.current === seat && !state.result;
  const dealer = seat === state.dealer;
  const relation = RELATION[position];
  const latestPosition =
    state.lastDiscard?.seat === seat ? position : null;
  const handBacks = Array.from({ length: player.hand.length }, (_, index) => (
    <TileVisual key={index} faceDown className="mj-back-mini" />
  ));
  return (
    <section
      className={`mj-seat mj-seat--${position} ${active ? "is-active" : ""}`}
      data-position={position}
      aria-label={`${relation} ${player.name}`}
    >
      <div className="mj-seat__identity">
        <PlayerAvatar
          characterId={player.characterId}
          name={player.name}
          isHuman={player.isHuman}
          wind={seatWind(seat, state.dealer)}
          active={active}
          size={position === "top" ? "md" : "sm"}
        />
        <div className="mj-seat__caption">
          <div className="mj-seat__name">
            {player.name}
            {dealer && <span className="mj-badge">庄</span>}
            {active && <span className="mj-turn-tag">出牌中</span>}
          </div>
          <div className="mj-seat__meta">
            <span>{relation}</span>
            <span>手牌 {player.hand.length}</span>
            {player.flowers.length > 0 && <span>花 {player.flowers.length}</span>}
          </div>
          <div className="mj-seat__score">{player.score} 分</div>
        </div>
      </div>
      <div
        className={`mj-hand-backs mj-hand-backs--${position}`}
        aria-label={`${relation}手牌 ${player.hand.length} 张`}
      >
        {handBacks}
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
