import type { ReactNode } from "react";
import { DIFFICULTY_OPTIONS } from "../settings";
import { CITY_BY_ID } from "../core/board";
import { formatMoney } from "../core/game";
import type { GameState, PendingCard } from "../core/types";
import type { Difficulty } from "../core/types";
import type { AudioSettings } from "../audio/settings";
import { CityFullDetails } from "./CityPanel";
import { CityScene } from "./CityScene";
import { characterAvatarUrl } from "./characterAvatars";
import { seatColor } from "./theme";

function ModalShell({
  id,
  children,
  className = "",
  testId,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <div className="dw-modal">
      <div
        className={`dw-modal__card ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        data-testid={testId}
      >
        {children}
      </div>
    </div>
  );
}

function AvatarName({
  state,
  seat,
  qualified = false,
}: {
  state: GameState;
  seat: number;
  qualified?: boolean;
}) {
  const player = state.players[seat];
  return (
    <span className="dw-avatar-name">
      <img src={characterAvatarUrl(player.characterId) ?? undefined} alt="" draggable={false} />
      <span>
        {qualified ? "你" : player.name}
        {qualified && <small> · {player.name}</small>}
      </span>
    </span>
  );
}

export function ResumeModal({
  state,
  onResume,
  onNewGame,
}: {
  state: GameState;
  onResume: () => void;
  onNewGame: () => void;
}) {
  const human = state.players[state.humanSeat ?? 0];
  return (
    <ModalShell id="dw-resume-title" testId="resume-modal">
      <p className="dw-eyebrow">棋盘还在等你</p>
      <h2 id="dw-resume-title">发现未完成的对局</h2>
      <p className="dw-modal__lead">
        {human.isHuman ? "你" : human.name} · {human.name} · 第 {state.round} 轮 · 现银{" "}
        {formatMoney(human.cash)} 两
      </p>
      <div className="dw-resume-preview">
        <AvatarName state={state} seat={human.seat} qualified />
      </div>
      <div className="dw-modal__actions">
        <button
          type="button"
          className="dw-btn dw-btn--primary"
          onClick={onResume}
          data-action="resume"
        >
          继续上一局
        </button>
        <button type="button" className="dw-btn" onClick={onNewGame} data-action="new-game">
          新开一局
        </button>
      </div>
    </ModalShell>
  );
}

export function ConfirmNewModal({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalShell id="dw-confirm-title" testId="confirm-new-modal">
      <p className="dw-eyebrow">重新开局</p>
      <h2 id="dw-confirm-title">放弃当前这局？</h2>
      <p className="dw-modal__lead">
        新开一局会清空当前未完成的地产、现银与事件牌进度；已经结束的结算不受影响。
      </p>
      <div className="dw-modal__actions">
        <button type="button" className="dw-btn" onClick={onCancel} data-action="cancel-new">
          继续当前对局
        </button>
        <button
          type="button"
          className="dw-btn dw-btn--primary"
          onClick={onConfirm}
          data-action="confirm-new"
        >
          新开一局
        </button>
      </div>
    </ModalShell>
  );
}

export function SettingsModal({
  difficulty,
  audioSettings,
  onDifficultyChange,
  onToggleBgm,
  onToggleSfx,
  onToggleVoice,
  onClose,
}: {
  difficulty: Difficulty;
  audioSettings: AudioSettings;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onToggleBgm: () => void;
  onToggleSfx: () => void;
  onToggleVoice: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell id="dw-settings-title" className="dw-modal__card--wide" testId="settings-modal">
      <div className="dw-modal__head">
        <div>
          <p className="dw-eyebrow">设置与规则</p>
          <h2 id="dw-settings-title">大富翁 · 富甲天下</h2>
        </div>
        <button
          type="button"
          className="dw-btn dw-btn--small"
          onClick={onClose}
          data-action="close-settings"
        >
          关闭
        </button>
      </div>

      <section className="dw-settings-section" aria-labelledby="dw-difficulty-title">
        <h3 id="dw-difficulty-title">电脑难度</h3>
        <div className="dw-segments" role="group" aria-label="电脑难度">
          {DIFFICULTY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`dw-segment ${difficulty === option.value ? "is-selected" : ""}`}
              aria-pressed={difficulty === option.value}
              onClick={() => onDifficultyChange(option.value)}
              data-difficulty={option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="dw-modal__hint">
          {DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.hint}
        </p>
      </section>

      <section className="dw-settings-section" aria-labelledby="dw-sound-title">
        <h3 id="dw-sound-title">声音</h3>
        <div className="dw-toggle-row">
          <span>背景音乐 · 长安市声</span>
          <button
            type="button"
            className={`dw-toggle ${audioSettings.bgm ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.bgm}
            aria-label="背景音乐开关"
            onClick={onToggleBgm}
            data-audio="bgm-setting"
          >
            {audioSettings.bgm ? "开" : "关"}
          </button>
        </div>
        <div className="dw-toggle-row">
          <span>棋盘音效 · 掷骰/购地/收租</span>
          <button
            type="button"
            className={`dw-toggle ${audioSettings.sfx ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.sfx}
            aria-label="音效开关"
            onClick={onToggleSfx}
            data-audio="sfx-setting"
          >
            {audioSettings.sfx ? "开" : "关"}
          </button>
        </div>
        <div className="dw-toggle-row">
          <span>角色开场白</span>
          <button
            type="button"
            className={`dw-toggle ${audioSettings.voice ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.voice}
            aria-label="角色开场白开关"
            onClick={onToggleVoice}
            data-audio="voice-setting"
          >
            {audioSettings.voice ? "开" : "关"}
          </button>
        </div>
      </section>

      <section className="dw-settings-section" aria-labelledby="dw-rules-title">
        <h3 id="dw-rules-title">玩法速览</h3>
        <ul className="dw-rule-list">
          <li>四人开局，各持现银 30,000 两。经过驿站领俸禄 3,000 两，停在驿站再得落脚赏银 1,500 两。</li>
          <li>沿长安城 48 格道路掷骰前进；每格道路旁是一块独立地块：44 处长安地标与驿站、税关、监牢、庙会四个角点各一块。建筑与招牌都在路边地块上，不占道路。8 处「名胜大盘」地价更高，最高可升至 4 级「名楼」。</li>
          <li>每次走到地块只能做一个动作：买地后本回合不能再升级，要下次再走到这块地才能升一级；落到自己的地产时每次也只升一级，不能在同一回合连续升级。</li>
          <li>过路费 = 基础租金 × 等级倍率（1 / 3 / 7 / 14）；同一街坊集齐四处地标，该坊租金翻倍。</li>
          <li>经过税关按现银两成缴纳商税，最低 500 两、不设上限。</li>
          <li>现银不足时自动按五成估值变卖地产；仍不足则破产。对局没有轮数上限，一直进行到只剩一位未破产者为止。</li>
          <li>庙会抽 23 张事件卡：长安城赏银、随喜、捐输、免费升级、回到驿站，另有财神、衰神、幸运星三种携带状态，以及会毁坏随机街坊建筑的随机天灾。人物可自由选择，玩家 1 位 + 电脑 3 位。</li>
        </ul>
      </section>
    </ModalShell>
  );
}

export function CardDialog({
  card,
  onDismiss,
}: {
  card: PendingCard;
  onDismiss: () => void;
}) {
  const city = card.cityId ? CITY_BY_ID[card.cityId as keyof typeof CITY_BY_ID] : null;
  return (
    <ModalShell id="dw-card-title" className="dw-card-dialog" testId="card-dialog">
      {city && (
        <div className="dw-card-dialog__scene">
          <CityScene cityId={city.id} />
          <span className="dw-card-dialog__stamp">庙会</span>
        </div>
      )}
      <div className="dw-card-dialog__body">
          <p className="dw-eyebrow">城坊事件 · {card.cityName}</p>
        <h2 id="dw-card-title">{card.title}</h2>
        <p className="dw-card-dialog__text">{card.text}</p>
        <p className="dw-card-dialog__result">{card.result}</p>
        <div className="dw-modal__actions">
          <button
            type="button"
            className="dw-btn dw-btn--primary"
            onClick={onDismiss}
            data-action="dismiss-card-modal"
          >
            收下
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function ResultModal({
  state,
  onAgain,
  onClose,
}: {
  state: GameState;
  onAgain: () => void;
  onClose: () => void;
}) {
  const result = state.result;
  if (!result) return null;
  const winner = state.players[result.winner];
  const humanWon = winner.isHuman;
  return (
    <ModalShell id="dw-result-title" className="dw-modal__card--wide" testId="result-modal">
      <div className="dw-result">
        <p className="dw-eyebrow">对局结算 · 第 {state.round} 轮</p>
        <h2 id="dw-result-title">
          {humanWon ? "你富甲天下！" : `${winner.name} 富甲天下`}
        </h2>
        <p className="dw-modal__lead">{result.reason}</p>
        <div className="dw-result__winner">
          <AvatarName state={state} seat={result.winner} qualified={winner.isHuman} />
          <span className="dw-result__winner-cash">{formatMoney(winner.cash)} 两现银</span>
        </div>
      </div>
      <ol className="dw-ranking">
        {result.ranking.map((row, index) => {
          const player = state.players[row.seat];
          return (
            <li key={row.seat} className={player.isHuman ? "is-human" : ""}>
              <span className="dw-ranking__no">{index + 1}</span>
              <span className="dw-ranking__seat" style={{ background: seatColor(row.seat) }} />
              <span className="dw-ranking__name">
                {player.isHuman ? (
                  <>
                    你<small> · {player.name}</small>
                  </>
                ) : (
                  player.name
                )}
              </span>
              <span className="dw-ranking__meta">地产 {row.properties}</span>
              <span className="dw-ranking__worth">{formatMoney(row.netWorth)} 两</span>
            </li>
          );
        })}
      </ol>
      <div className="dw-modal__actions">
        <button
          type="button"
          className="dw-btn dw-btn--primary"
          onClick={onAgain}
          data-action="play-again"
        >
          再来一局
        </button>
        <button type="button" className="dw-btn" onClick={onClose} data-action="close-result">
          查看棋盘
        </button>
      </div>
    </ModalShell>
  );
}

export function CityInfoModal({
  state,
  tileIndex,
  onClose,
}: {
  state: GameState;
  tileIndex: number;
  onClose: () => void;
}) {
  return (
    <ModalShell id="dw-city-info-title" className="dw-modal__card--city" testId="city-info-modal">
      <div className="dw-modal__head">
        <div>
          <p className="dw-eyebrow">长安全图</p>
          <h2 id="dw-city-info-title">长安与地标</h2>
        </div>
        <button
          type="button"
          className="dw-btn dw-btn--small"
          onClick={onClose}
          data-action="close-city-info"
        >
          关闭
        </button>
      </div>
      <CityFullDetails state={state} tileIndex={tileIndex} />
    </ModalShell>
  );
}

export function LogModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const entries = state.log.slice(-80).reverse();
  return (
    <ModalShell id="dw-log-title" className="dw-modal__card--wide" testId="log-modal">
      <div className="dw-modal__head">
        <div>
          <p className="dw-eyebrow">棋局脉络</p>
          <h2 id="dw-log-title">对局记录</h2>
        </div>
        <button type="button" className="dw-btn dw-btn--small" onClick={onClose} data-action="close-log">
          关闭
        </button>
      </div>
      <ol className="dw-log-list">
        {entries.map((entry) => (
          <li key={entry.id} className={`dw-log--${entry.tone ?? "normal"}`}>
            {entry.text}
          </li>
        ))}
      </ol>
    </ModalShell>
  );
}
