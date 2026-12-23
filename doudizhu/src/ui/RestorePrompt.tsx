import type { GameState } from "../core/engine";
import type { SessionState } from "../core/session";
import { PlayerAvatar } from "./PlayerAvatar";

interface RestorePromptProps {
  game: GameState;
  session: SessionState;
  names: readonly string[];
  onContinue: () => void;
  onRestart: () => void;
}

export function RestorePrompt({
  game,
  session,
  names,
  onContinue,
  onRestart,
}: RestorePromptProps) {
  return (
    <div
      className="overlay restore-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-title"
    >
      <div className="restore-modal">
        <div className="restore-eyebrow">发现上一局进度</div>
        <h2 id="restore-title">继续上一局？</h2>
        <p className="restore-message">
          上次关闭时第 {session.rounds + 1} 局还没有打完。保留当前手牌、叫分进度、积分和战绩，还是重新开始？
        </p>

        <div className="restore-players" aria-label="上一局玩家积分">
          {names.map((name, player) => (
            <div key={player} className="restore-player">
              <PlayerAvatar
                role={
                  game.landlord === null
                    ? null
                    : player === game.landlord
                      ? "landlord"
                      : "farmer"
                }
                size="sm"
              />
              <span className="restore-player-name">{name}</span>
              <strong>{session.balances[player]}</strong>
            </div>
          ))}
        </div>

        <div className="restore-actions">
          <button type="button" className="btn btn--ghost" onClick={onRestart}>
            重新开局
          </button>
          <button type="button" className="btn btn--primary" onClick={onContinue}>
            继续上一局
          </button>
        </div>
      </div>
    </div>
  );
}
