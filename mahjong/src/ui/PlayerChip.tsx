import type { CSSProperties } from "react";
import { characterName } from "../characters";
import { seatWind, tileName, windName } from "../core/tiles";
import type { GameState, Seat } from "../core/types";
import { PlayerAvatar } from "./PlayerAvatar";

export type ChipPosition = "top" | "left" | "right" | "bottom";

const RELATION: Record<Exclude<ChipPosition, "bottom">, string> = {
  top: "对家",
  left: "上家",
  right: "下家",
};

/** 缩在桌角的玩家名牌：头像、姓名、关系、风位、分数和听牌等状态。 */
export function PlayerChip({
  state,
  seat,
  position,
  tenpai = false,
}: {
  state: GameState;
  seat: Seat;
  position: ChipPosition;
  tenpai?: boolean;
}) {
  const player = state.players[seat];
  const active =
    state.phase === "discard" && state.current === seat && !state.result;
  const dealer = state.dealer === seat;
  const wind = seatWind(seat, state.dealer);
  const isHuman = player.isHuman;
  const relation = position === "bottom" ? "你" : RELATION[position];
  const flowerText =
    player.flowers.length > 0
      ? `花牌 ${player.flowers.map((tile) => tileName(tile)).join("、")}`
      : "";
  const label = [
    isHuman ? "你" : player.name,
    player.characterId ? characterName(player.characterId) : "",
    relation,
    `${windName(wind)}家`,
    `${player.score} 分`,
    `手牌 ${player.hand.length} 张`,
    flowerText,
    tenpai ? "听牌" : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      className={`mj-player-chip mj-player-chip--${position} ${
        active ? "is-active" : ""
      } ${isHuman ? "is-human" : ""}`}
      data-position={position}
      style={
        position === "left" || position === "right"
          ? ({ "--side-count": player.hand.length } as CSSProperties)
          : undefined
      }
      aria-label={label}
      title={label}
    >
      <PlayerAvatar
        characterId={player.characterId}
        name={player.name}
        isHuman={isHuman}
        wind={wind}
        active={active}
        size={isHuman ? "md" : "sm"}
        showWind={false}
      />
      <div className="mj-player-chip__body">
        <div className="mj-player-chip__name">
          {isHuman ? (
            <>
              <strong>你</strong>
              {player.characterId && (
                <span className="mj-player-chip__character">
                  {" "}
                  · {characterName(player.characterId)}
                </span>
              )}
            </>
          ) : (
            <strong>{player.name}</strong>
          )}
          {dealer && <span className="mj-badge">庄</span>}
          {active && <span className="mj-turn-tag">出牌中</span>}
          {isHuman && tenpai && (
            <span className="mj-tenpai" data-testid="tenpai">
              听牌
            </span>
          )}
        </div>
        <div className="mj-player-chip__meta">
          {position !== "bottom" && <span>{relation}</span>}
          <span>{windName(wind)}家</span>
          <span>{player.score} 分</span>
          {player.flowers.length > 0 && (
            <span title={flowerText}>花{player.flowers.length}</span>
          )}
          {isHuman &&
            state.current === seat &&
            state.phase === "discard" &&
            state.drawnTile && (
            <span className="mj-player-chip__drawn">
              刚摸 {tileName(state.drawnTile)}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
