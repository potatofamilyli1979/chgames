import type { GameState } from "../core/engine";

interface ResultOverlayProps {
  game: GameState;
  human: number;
  names: readonly string[];
  onRestart: () => void;
}

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function ResultOverlay({ game, human, names, onRestart }: ResultOverlayProps) {
  const settlement = game.settlement;
  if (!settlement) return null;

  const humanIsLandlord = game.landlord === human;
  const humanWon = (settlement.winner === "landlord") === humanIsLandlord;
  const extras = [
    settlement.bombCount > 0 ? `炸弹 ×${settlement.bombCount}` : null,
    settlement.rocketCount > 0 ? `王炸 ×${settlement.rocketCount}` : null,
    settlement.spring ? "春天" : null,
    settlement.antiSpring ? "反春" : null,
  ].filter((item): item is string => item !== null);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className={`result-modal ${humanWon ? "is-win" : "is-lose"}`}>
        <div className="result-eyebrow">本局结算</div>
        <h2 id="result-title">{humanWon ? "你赢了" : "你输了"}</h2>
        <div className="result-sub">
          {settlement.winner === "landlord" ? "地主获胜" : "农民获胜"}
        </div>

        <div className="result-scores">
          {names.map((name, player) => (
            <div key={player} className={`score-row ${player === human ? "is-human" : ""}`}>
              <span className="score-name">
                {name}
                {player === game.landlord ? " · 地主" : " · 农民"}
              </span>
              <span
                className={`score-delta ${
                  settlement.deltas[player]! > 0 ? "is-positive" : "is-negative"
                }`}
              >
                {formatDelta(settlement.deltas[player]!)}
              </span>
            </div>
          ))}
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

        <button type="button" className="btn btn--primary result-restart" onClick={onRestart}>
          再来一局
        </button>
      </div>
    </div>
  );
}
