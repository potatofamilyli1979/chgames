import type { ReactNode } from "react";
import { getHumanSeat, isMatchOver } from "../core/game";
import { seatWind, sortTiles, windName } from "../core/tiles";
import type { GameState } from "../core/types";
import type { AudioSettings } from "../audio/settings";
import type { Difficulty } from "../core/types";
import { DIFFICULTY_OPTIONS } from "../settings";
import { MeldRow, StaticHand, TileVisual } from "./TileFace";

function ModalCard({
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
    <div className="mj-modal">
      <div
        className={`mj-modal__card ${className}`}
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

export function ResumeModal({
  state,
  onResume,
  onNewGame,
}: {
  state: GameState;
  onResume: () => void;
  onNewGame: () => void;
}) {
  const humanSeat = getHumanSeat(state) ?? 0;
  const human = state.players[humanSeat];
  return (
    <ModalCard id="mj-resume-title" testId="resume-modal">
      <p className="mj-eyebrow">牌桌还在等你</p>
      <h2 id="mj-resume-title">发现未完成的对局</h2>
      <p className="mj-modal__lead">
        第 {state.handNumber} 局 · 圈风{windName(state.roundWind)} · 你是
        {windName(seatWind(humanSeat, state.dealer))}家 · 牌墙 {state.wall.length} 张 · 累计{" "}
        {human.score} 分
      </p>
      <div className="mj-modal__actions">
        <button type="button" className="mj-btn mj-btn--primary" onClick={onResume} data-action="resume">
          继续上一局
        </button>
        <button type="button" className="mj-btn" onClick={onNewGame} data-action="new-game">
          新开一局
        </button>
      </div>
    </ModalCard>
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
    <ModalCard id="mj-confirm-title">
      <p className="mj-eyebrow">重新开局</p>
      <h2 id="mj-confirm-title">放弃当前这局？</h2>
      <p className="mj-modal__lead">
        新开一局会清空当前未完成的手牌、牌墙和累计比分。已经结束并显示的结算不受影响。
      </p>
      <div className="mj-modal__actions">
        <button type="button" className="mj-btn" onClick={onCancel} data-action="cancel-new">
          继续当前对局
        </button>
        <button type="button" className="mj-btn mj-btn--primary" onClick={onConfirm} data-action="confirm-new">
          新开一局
        </button>
      </div>
    </ModalCard>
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
    <ModalCard id="mj-settings-title" className="mj-modal__card--wide" testId="settings-modal">
      <div className="mj-modal__head">
        <div>
          <p className="mj-eyebrow">设置与规则</p>
          <h2 id="mj-settings-title">国标麻将</h2>
        </div>
        <button type="button" className="mj-btn mj-btn--small" onClick={onClose} data-action="close-settings">
          关闭
        </button>
      </div>

      <section className="mj-settings-section" aria-labelledby="mj-difficulty-title">
        <h3 id="mj-difficulty-title">电脑难度</h3>
        <div className="mj-segments" role="group" aria-label="电脑难度">
          {DIFFICULTY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`mj-segment ${difficulty === option.value ? "is-selected" : ""}`}
              aria-pressed={difficulty === option.value}
              onClick={() => onDifficultyChange(option.value)}
              data-difficulty={option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="mj-modal__hint">
          {DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.hint}
        </p>
      </section>

      <section className="mj-settings-section" aria-labelledby="mj-sound-title">
        <h3 id="mj-sound-title">声音</h3>
        <div className="mj-toggle-row">
          <span>背景音乐 · 牌桌闲声</span>
          <button
            type="button"
            className={`mj-toggle ${audioSettings.bgm ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.bgm}
            aria-label="背景音乐开关"
            onClick={onToggleBgm}
            data-audio="bgm-setting"
          >
            {audioSettings.bgm ? "开" : "关"}
          </button>
        </div>
        <div className="mj-toggle-row">
          <span>本地音效</span>
          <button
            type="button"
            className={`mj-toggle ${audioSettings.sfx ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.sfx}
            aria-label="音效开关"
            onClick={onToggleSfx}
            data-audio="sfx-setting"
          >
            {audioSettings.sfx ? "开" : "关"}
          </button>
        </div>
        <div className="mj-toggle-row">
          <span>人声播报 · 角色开场白</span>
          <button
            type="button"
            className={`mj-toggle ${audioSettings.voice ? "is-on" : ""}`}
            role="switch"
            aria-checked={audioSettings.voice}
            aria-label="人声播报开关"
            onClick={onToggleVoice}
            data-audio="voice-setting"
          >
            {audioSettings.voice ? "开" : "关"}
          </button>
        </div>
        <p className="mj-modal__hint">
          背景音乐为“牌桌闲声”的 60 秒本地循环；牌桌音效为本地 WAV；人声播报目前用于每场开局
          四位角色的开场白。三项开关分别记忆，不会请求外部网络。
        </p>
      </section>

      <section className="mj-settings-section" aria-labelledby="mj-rules-title">
        <h3 id="mj-rules-title">规则速览</h3>
        <ul className="mj-rules">
          <li>144 张牌，含 8 张花牌；共四家，庄家先出牌，按逆时针轮转。</li>
          <li>每人起手 1000 分；每次和牌结算后，只要有一家降到 0 分或以下，整场结束。</li>
          <li>8 番起和。花牌每张 1 番，但花牌番数不计入起和。</li>
          <li>截和制：一张牌有多家可和时，离出牌者最近的一家和牌，不设一炮多响。</li>
          <li>支持吃、碰、明杠、暗杠、补杠、抢杠和、杠上开花、海底捞月、妙手回春与荒牌流局。</li>
          <li>圈风刻、门风刻和三档电脑难度都会在牌桌上实时生效。</li>
        </ul>
      </section>
    </ModalCard>
  );
}

function formatScore(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function finalHand(state: GameState): {
  tiles: string[];
  winningTile: string | null;
  melds: GameState["players"][number]["melds"];
  flowers: string[];
} | null {
  if (!state.result || state.result.kind !== "win" || !state.result.snapshot) return null;
  const snapshot = state.result.snapshot;
  const winningTile = snapshot.winningTile;
  if (state.result.winKind === "self-draw") {
    return {
      tiles: snapshot.hand,
      winningTile,
      melds: snapshot.melds,
      flowers: snapshot.flowers,
    };
  }
  return {
    tiles: winningTile ? [...snapshot.hand, winningTile] : snapshot.hand,
    winningTile,
    melds: snapshot.melds,
    flowers: snapshot.flowers,
  };
}

function resultTitle(state: GameState): string {
  const result = state.result;
  if (!result) return "";
  if (result.kind === "draw") return "荒牌流局";
  const winner = result.winner;
  if (winner === null) return "本局结束";
  const name = state.players[winner].name;
  if (result.winKind === "self-draw") return `${name} 自摸`;
  if (result.winKind === "robbed-kong") return `${name} 抢杠和`;
  return `${name} 点和`;
}

export function ResultModal({
  state,
  onNext,
  onReset,
}: {
  state: GameState;
  onNext: () => void;
  onReset: () => void;
}) {
  const result = state.result;
  if (!result) return null;
  const hand = finalHand(state);
  const winner = result.winner === null ? null : state.players[result.winner];
  const winnerWind = result.winner === null ? null : seatWind(result.winner, state.dealer);
  const humanSeat = getHumanSeat(state);
  const isWin = result.kind === "win";
  const matchOver = isMatchOver(state);
  const bankruptNames = matchOver
    ? state.players
        .filter((player) => result.scores[player.seat] <= 0)
        .map((player) => player.name)
        .join("、")
    : "";
  return (
    <ModalCard id="mj-result-title" className="mj-modal__card--wide" testId="result-modal">
      <p className="mj-eyebrow">
        {matchOver ? "整局结束" : isWin ? "本局结算" : "流局结算"}
      </p>
      <h2 id="mj-result-title">{resultTitle(state)}</h2>
      {matchOver && (
        <p className="mj-modal__lead mj-match-end" data-testid="match-end">
          整局结束：{bankruptNames} 已输光（分数降到 0 或以下）。每人起手 1000 分，
          任一家输光即结束本场。
        </p>
      )}
      {isWin && winner && result.evaluation ? (
        <>
          <p className="mj-modal__lead">
            {winner.name}
            {winnerWind !== null ? ` · ${windName(winnerWind)}家` : ""} ·{" "}
            {result.winKind === "self-draw"
              ? "自摸"
              : result.winKind === "robbed-kong"
                ? "抢杠和"
                : "点和"}{" "}
            · 共 {result.evaluation.totalFan} 番
            {result.fromSeat !== null
              ? `（点炮：${state.players[result.fromSeat].name}）`
              : ""}
          </p>
          {hand && (
            <div className="mj-result-hand">
              <div className="mj-result-hand__tiles">
                <StaticHand tiles={hand.tiles} winningTile={hand.winningTile} />
              </div>
              <MeldRow melds={hand.melds} />
              {hand.flowers.length > 0 && (
                <div className="mj-flowers">
                  <span className="mj-flowers__label">花牌</span>
                  {sortTiles(hand.flowers).map((tile, index) => (
                    <TileVisual key={`${tile}-${index}`} tile={tile} />
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="mj-result-grid">
            <div>
              <h3>番种明细</h3>
              <table className="mj-fan-table">
                <thead>
                  <tr>
                    <th scope="col">番种</th>
                    <th scope="col">数量</th>
                    <th scope="col">番</th>
                  </tr>
                </thead>
                <tbody>
                  {result.evaluation.fans.map((fan) => (
                    <tr key={fan.name}>
                      <td>{fan.name}</td>
                      <td>{fan.count > 1 ? `×${fan.count}` : "1"}</td>
                      <td>{fan.fan * fan.count}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">起和番（不含花牌）</th>
                    <td />
                    <td>{result.evaluation.nonFlowerFan}</td>
                  </tr>
                  <tr>
                    <th scope="row">总分（含花牌）</th>
                    <td />
                    <td>{result.evaluation.totalFan}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="mj-modal__hint">
                自摸：三家各付 8 + 总番；点和/抢杠和：点炮者付 8 + 总番，另两家各付 8。
              </p>
            </div>
            <div>
              <h3>分数</h3>
              <table className="mj-score-table">
                <thead>
                  <tr>
                    <th scope="col">座位</th>
                    <th scope="col">本局</th>
                    <th scope="col">累计</th>
                  </tr>
                </thead>
                <tbody>
                  {state.players.map((player) => (
                    <tr key={player.seat} className={player.seat === humanSeat ? "is-human" : ""}>
                      <td>
                        {player.name}
                        {player.seat === result.winner ? " · 和" : ""}
                      </td>
                      <td className={result.deltas[player.seat] >= 0 ? "is-plus" : "is-minus"}>
                        {formatScore(result.deltas[player.seat])}
                      </td>
                      <td>{result.scores[player.seat]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <p className="mj-modal__lead">
          {result.reason}。
          {matchOver
            ? "本局不计分，整局结束。"
            : "本局不计分，牌墙与手牌已经重置；下一局庄家按规则轮转。"}
        </p>
      )}
      <div className="mj-score-summary">
        {state.players.map((player) => (
          <span key={player.seat}>
            {player.name} <strong>{result.scores[player.seat]}</strong>
          </span>
        ))}
      </div>
      <div className="mj-modal__actions">
        {matchOver ? (
          <button
            type="button"
            className="mj-btn mj-btn--primary"
            onClick={onReset}
            data-action="reset-match"
          >
            再来一局
          </button>
        ) : (
          <>
            <button
              type="button"
              className="mj-btn mj-btn--primary"
              onClick={onNext}
              data-action="next-hand"
            >
              再来一局
            </button>
            <button type="button" className="mj-btn" onClick={onReset} data-action="reset-match">
              重置比分
            </button>
          </>
        )}
      </div>
      <p className="mj-modal__hint">
        {matchOver
          ? "整局已结束；再来一局会重新从每人 1000 分开始，并重抽本桌角色。"
          : "再来一局保留累计分：庄家和牌连庄，否则轮庄；轮过一圈进一圈风。每人起手 1000 分，任一家降到 0 分或以下整局结束。"}
      </p>
    </ModalCard>
  );
}
