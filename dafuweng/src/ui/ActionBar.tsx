import { MAX_LEVEL, TILE_BY_INDEX, upgradeCostFor } from "../core/board";
import { canBuyTile, canUpgradeTile, formatMoney } from "../core/game";
import type { GameState } from "../core/types";
import { characterAvatarUrl } from "./characterAvatars";
import { seatColor } from "./theme";

function aiPhaseText(state: GameState): string {
  switch (state.phase) {
    case "await-roll":
      return "准备掷骰";
    case "await-buy":
      return "正在考虑置地";
    case "await-upgrade":
      return "正在考虑扩建";
    case "await-card":
      return "正在查看事件卡";
    case "await-end":
      return "整理行装";
    case "ended":
      return "对局结束";
    default:
      return "思考中";
  }
}

export function ActionBar({
  state,
  busy,
  onRoll,
  onBuy,
  onSkipBuy,
  onUpgrade,
  onEndTurn,
  onDismissCard,
}: {
  state: GameState;
  busy: boolean;
  onRoll: () => void;
  onBuy: () => void;
  onSkipBuy: () => void;
  onUpgrade: () => void;
  onEndTurn: () => void;
  onDismissCard: () => void;
}) {
  const current = state.players[state.current];
  const humanTurn = current.isHuman && !state.result;
  const tile = state.pendingTile !== null ? TILE_BY_INDEX[state.pendingTile] : null;
  const property = state.pendingTile !== null ? state.ownership[String(state.pendingTile)] : null;
  const disabled = busy || Boolean(state.result);
  const canBuy = canBuyTile(state);
  const canUpgrade = canUpgradeTile(state);

  let hint = "";
  if (state.result) {
    hint = "本局已经结束。";
  } else if (current.bankrupt) {
    hint = "你已破产，正在观战。";
  } else if (busy) {
    hint = "棋子行进中…";
  } else if (!humanTurn) {
    hint = aiPhaseText(state);
  } else if (state.phase === "await-roll") {
    hint = "掷两颗骰子，沿长安四十八格棋盘逐格前进。";
  } else if (state.phase === "await-buy" && tile) {
    hint = `是否花 ${formatMoney(tile.price ?? 0)} 两买下${tile.name}？`;
  } else if (state.phase === "await-upgrade" && tile && property) {
    hint = `花费 ${formatMoney(upgradeCostFor(tile.index, property.level))} 两，将${tile.name}升至 ${
      property.level + 1
    } 级？`;
  } else if (state.phase === "await-end") {
    hint = "本回合结束，确认后把骰子交给下一位。";
  } else if (state.phase === "await-card") {
    hint = "先收下庙会事件卡。";
  }

  return (
    <section
      className={`dw-actions ${humanTurn ? "is-human" : "is-ai"} ${
        current.isHuman ? "is-mine" : ""
      }`}
      style={{ ["--seat-color" as string]: seatColor(current.seat) }}
      aria-live="polite"
      data-testid="action-bar"
      data-phase={state.phase}
      data-human-turn={humanTurn ? "true" : "false"}
    >
      <div className="dw-actions__who">
        <img
          src={characterAvatarUrl(current.characterId) ?? undefined}
          alt=""
          draggable={false}
        />
        <div>
          <strong>{current.isHuman ? "你的回合" : `${current.name}的回合`}</strong>
          <span>{hint}</span>
        </div>
      </div>

      <div className="dw-actions__controls">
        {!state.result && humanTurn && (
          <>
            {state.phase === "await-roll" && (
              <button
                type="button"
                className="dw-btn dw-btn--primary dw-btn--roll"
                onClick={onRoll}
                disabled={disabled}
                data-action="roll-dice"
              >
                {busy ? "行棋中…" : "掷骰子"}
              </button>
            )}

            {state.phase === "await-buy" && (
              <>
                <button
                  type="button"
                  className="dw-btn dw-btn--primary"
                  onClick={onBuy}
                  disabled={disabled || !canBuy}
                  data-action="buy"
                >
                  购买
                </button>
                <button
                  type="button"
                  className="dw-btn"
                  onClick={onSkipBuy}
                  disabled={disabled}
                  data-action="skip-buy"
                >
                  放弃
                </button>
              </>
            )}

            {state.phase === "await-upgrade" && (
              <>
                <button
                  type="button"
                  className="dw-btn dw-btn--primary"
                  onClick={onUpgrade}
                  disabled={disabled || !canUpgrade || !property}
                  data-action="upgrade"
                >
                  {property && property.level >= MAX_LEVEL ? "已满级" : "升级"}
                </button>
                <button
                  type="button"
                  className="dw-btn"
                  onClick={onEndTurn}
                  disabled={disabled}
                  data-action="end-turn"
                >
                  结束回合
                </button>
              </>
            )}

            {state.phase === "await-end" && (
              <button
                type="button"
                className="dw-btn dw-btn--primary"
                onClick={onEndTurn}
                disabled={disabled}
                data-action="end-turn"
              >
                结束回合
              </button>
            )}

            {state.phase === "await-card" && (
              <button
                type="button"
                className="dw-btn"
                onClick={onDismissCard}
                disabled={disabled}
                data-action="dismiss-card"
              >
                查看事件卡
              </button>
            )}
          </>
        )}

        {!state.result && !humanTurn && (
          <span className="dw-actions__dots" aria-label="电脑正在行动">
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
    </section>
  );
}
