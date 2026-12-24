import { sortCards } from "../core/cards";
import type { GameState } from "../core/engine";
import type { SessionState } from "../core/session";
import { PlayingCard } from "./CardView";
import { PlayerAvatar } from "./PlayerAvatar";
import { VictoryMedal } from "./VictoryMedal";

interface ResultOverlayProps {
  game: GameState;
  session: SessionState;
  human: number;
  names: readonly string[];
  onNextRound: () => void;
  onRestart: () => void;
}

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

interface RemainingCardsPanelProps {
  side: "left" | "right";
  name: string;
  role: "landlord" | "farmer" | null;
  cards: readonly number[];
}

function RemainingCardsPanel({ side, name, role, cards }: RemainingCardsPanelProps) {
  const sorted = sortCards([...cards]);
  const roleText = role === "landlord" ? "地主" : role === "farmer" ? "农民" : "玩家";
  return (
    <aside
      className={`result-remaining result-remaining--${side}`}
      aria-label={`${name} 的剩余手牌`}
    >
      <div className="result-remaining-head">
        <PlayerAvatar role={role} size="sm" />
        <div className="result-remaining-info">
          <span className="result-remaining-name">{name}</span>
          <span className="result-remaining-meta">
            {roleText}
            {sorted.length > 0 ? ` · 剩 ${sorted.length} 张` : ""}
          </span>
        </div>
      </div>
      {sorted.length > 0 ? (
        <div className="result-remaining-cards">
          {sorted.map((card) => (
            <PlayingCard key={card} card={card} size="xs" />
          ))}
        </div>
      ) : (
        <div className="result-remaining-empty">已出完</div>
      )}
    </aside>
  );
}

export function ResultOverlay({
  game,
  session,
  human,
  names,
  onNextRound,
  onRestart,
}: ResultOverlayProps) {
  const settlement = game.settlement;
  if (!settlement) return null;

  const humanIsLandlord = game.landlord === human;
  const humanWon = (settlement.winner === "landlord") === humanIsLandlord;
  const ended = session.ended;
  const busted = names.filter((_, player) => (session.balances[player] ?? 0) <= 0);
  const winnerText = settlement.winner === "landlord" ? "地主获胜" : "农民获胜";
  const leftPlayer = (human + 2) % 3;
  const rightPlayer = (human + 1) % 3;
  const extras = [
    settlement.doubled ? "地主加倍 ×2" : null,
    settlement.bombCount > 0 ? `炸弹 ×${settlement.bombCount}` : null,
    settlement.rocketCount > 0 ? `王炸 ×${settlement.rocketCount}` : null,
    settlement.spring ? "春天 ×2" : null,
    settlement.antiSpring ? "反春 ×2" : null,
  ].filter((item): item is string => item !== null);

  return (
    <div
      className="overlay result-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-title"
    >
      <div className="result-stage">
        <RemainingCardsPanel
          side="left"
          name={names[leftPlayer]!}
          role={leftPlayer === game.landlord ? "landlord" : "farmer"}
          cards={game.hands[leftPlayer]!}
        />
        <div className={`result-modal ${humanWon ? "is-win" : "is-lose"} ${ended ? "is-ended" : ""}`}>
        {humanWon && (
          <div className="result-medal">
            <VictoryMedal />
          </div>
        )}
        <div className="result-eyebrow">
          {ended ? `最终结算 · 共 ${session.rounds} 局` : `第 ${session.rounds} 局结算`}
        </div>
        <h2 id="result-title">{ended ? "牌局结束" : humanWon ? "你赢了" : "你输了"}</h2>
        <div className="result-sub">
          {ended ? `${busted.join("、")} 输光了` : winnerText}
        </div>
        {ended && <div className="result-round-outcome">最后一局：{winnerText}</div>}

        <div className="session-table" role="table" aria-label="牌局积分和胜负统计">
          <div className="session-table-head" role="row">
            <span role="columnheader">玩家</span>
            <span role="columnheader">本局</span>
            <span role="columnheader">积分</span>
            <span role="columnheader">战绩</span>
          </div>
          {names.map((name, player) => {
            const delta = settlement.deltas[player] ?? 0;
            const balance = session.balances[player] ?? 0;
            const wins = session.wins[player] ?? 0;
            const losses = session.losses[player] ?? 0;
            return (
              <div
                key={player}
                role="row"
                className={[
                  "session-table-row",
                  player === human ? "is-human" : "",
                  balance <= 0 ? "is-bust" : "",
                ]
                  .filter(Boolean)
                .join(" ")}
              >
                <span role="cell" className="session-cell-player">
                  <PlayerAvatar
                    role={player === game.landlord ? "landlord" : "farmer"}
                    size="sm"
                  />
                  <span className="session-player-text">
                    {name}
                    <small>{player === game.landlord ? "地主" : "农民"}</small>
                  </span>
                </span>
                <span
                  role="cell"
                  className={`score-delta ${delta > 0 ? "is-positive" : "is-negative"}`}
                >
                  {formatDelta(delta)}
                </span>
                <span role="cell" className="session-cell-balance">
                  {balance}
                </span>
                <span role="cell" className="session-cell-record">
                  {wins}胜 {losses}负
                </span>
              </div>
            );
          })}
        </div>

        <div className="result-formula">
          <span>底分 {settlement.baseScore}</span>
          <span>×</span>
          <span>倍数 {settlement.multiplier}</span>
          <span>=</span>
          <span>每份 {settlement.unit} 分</span>
        </div>

        {extras.length > 0 && (
          <div className="result-extras">
            {extras.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        )}

        <div className="result-actions">
          {!ended && (
            <button type="button" className="btn btn--ghost" onClick={onRestart}>
              重新开局
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary result-restart"
            onClick={ended ? onRestart : onNextRound}
          >
            {ended ? "重新开局" : "下一局"}
          </button>
        </div>
      </div>
        <RemainingCardsPanel
          side="right"
          name={names[rightPlayer]!}
          role={rightPlayer === game.landlord ? "landlord" : "farmer"}
          cards={game.hands[rightPlayer]!}
        />
      </div>
    </div>
  );
}
