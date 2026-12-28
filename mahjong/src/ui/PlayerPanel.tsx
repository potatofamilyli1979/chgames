import { seatWind, windName } from "../core/tiles";
import type { GameState, Seat } from "../core/types";
import { MeldRow, RiverRow, TileVisual } from "./TileFace";

const RELATION: Record<number, string> = {
  1: "下家",
  2: "对家",
  3: "上家",
};

export function PlayerPanel({
  state,
  seat,
  relation,
}: {
  state: GameState;
  seat: Seat;
  relation: number;
}) {
  const player = state.players[seat];
  const wind = seatWind(seat, state.dealer);
  const active = state.phase === "discard" && state.current === seat && !state.result;
  const dealer = seat === state.dealer;
  return (
    <section
      className={`mj-seat ${active ? "is-active" : ""}`}
      aria-label={`${RELATION[relation]} ${player.name}`}
      data-seat={seat}
    >
      <div className="mj-seat__head">
        <span className={`mj-wind mj-wind--${wind}`} aria-label={`${windName(wind)}家`}>
          {windName(wind)}
        </span>
        <span className="mj-seat__name">
          {player.name}
          {dealer && <span className="mj-badge">庄</span>}
        </span>
        <span className="mj-seat__score">{player.score} 分</span>
      </div>
      <div className="mj-seat__meta">
        <span>{RELATION[relation]}</span>
        <span>手牌 {player.hand.length}</span>
        {player.flowers.length > 0 && <span>花 {player.flowers.length}</span>}
        {active && <span className="mj-turn-tag">出牌中</span>}
      </div>
      <div className="mj-seat-hand-backs" aria-hidden="true">
        {Array.from({ length: player.hand.length }, (_, index) => (
          <TileVisual key={index} faceDown className="mj-back-mini" />
        ))}
      </div>
      <MeldRow melds={player.melds} hideConcealed />
      <RiverRow tiles={player.discards} label={`${player.name} 的牌河`} />
    </section>
  );
}
