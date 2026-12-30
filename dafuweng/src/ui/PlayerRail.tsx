import { ownedCount, netWorth } from "../core/board";
import { formatMoney } from "../core/game";
import { GOD_COLORS, GOD_GLYPHS, GOD_HINTS, GOD_NAMES, activeGods } from "../core/gods";
import type { GameState } from "../core/types";
import { characterAvatarUrl } from "./characterAvatars";
import { SEAT_COLORS } from "./theme";

export function PlayerRail({ state }: { state: GameState }) {
  return (
    <section className="dw-players" aria-label="四家信息">
      {state.players.map((player) => {
        const active = state.current === player.seat && !state.result;
        const seats = ownedCount(state.ownership, player.seat);
        return (
          <article
            key={player.seat}
            className={`dw-player ${active ? "is-current" : ""} ${
              player.isHuman ? "is-human" : ""
            } ${player.bankrupt ? "is-bankrupt" : ""}`}
            style={{ ["--seat-color" as string]: SEAT_COLORS[player.seat] }}
            aria-current={active ? "true" : undefined}
            data-seat={player.seat}
            data-current={active ? "true" : "false"}
          >
            <div className="dw-player__avatar">
              <img
                src={characterAvatarUrl(player.characterId) ?? undefined}
                alt={`${player.name}头像`}
                draggable={false}
              />
              <span className="dw-player__seat">{player.seat + 1}</span>
            </div>
            <div className="dw-player__main">
              <h3>
                {player.isHuman ? "你" : player.name}
                {player.isHuman && <span className="dw-player__role">· {player.name}</span>}
              </h3>
              <p className="dw-player__cash">
                {formatMoney(player.cash)} <small>两</small>
              </p>
              {activeGods(player.gods).length > 0 && (
                <div className="dw-player__gods" aria-label="携带的神明">
                  {activeGods(player.gods).map((entry) => (
                    <span
                      key={entry.god}
                      className="dw-player__god"
                      style={{ ["--god-color" as string]: GOD_COLORS[entry.god] }}
                      title={`${GOD_NAMES[entry.god]}：${GOD_HINTS[entry.god]}，剩余 ${entry.turns} 个自己的回合`}
                    >
                      {GOD_GLYPHS[entry.god]}
                      <small>{entry.turns}</small>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="dw-player__meta">
              <span>地产 {seats}</span>
              <span>身家 {formatMoney(netWorth(state, player.seat))}</span>
            </div>
            {player.bankrupt ? (
              <span className="dw-player__flag dw-player__flag--danger">破产</span>
            ) : active ? (
              <span className="dw-player__flag">行棋</span>
            ) : player.jailTurns > 0 ? (
              <span className="dw-player__flag dw-player__flag--jail">服刑</span>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
