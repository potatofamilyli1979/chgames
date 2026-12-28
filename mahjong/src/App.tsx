import { useEffect, useMemo, useRef, useState } from "react";
import { aiStep } from "./ai/ai";
import { shantenOf } from "./ai/shanten";
import { mahjongAudio } from "./audio/audio";
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from "./audio/settings";
import {
  createGame,
  createNextHand,
  declareSelfKong,
  declareWin,
  discardTile,
  getHumanSeat,
  getSelfKongOptions,
  getSelfWin,
  resetToNewGame,
  respondHuman,
} from "./core/game";
import { seatWind, tileName, windName, type TileId } from "./core/tiles";
import type { Difficulty, GameState, HumanAction, Seat } from "./core/types";
import { characterName } from "./characters";
import { clearSavedGame, loadSavedGame, saveGame } from "./persistence";
import { isTauriRuntime } from "./runtime";
import { loadDifficulty, saveDifficulty } from "./settings";
import { ConfirmNewModal, ResumeModal, ResultModal, SettingsModal } from "./ui/Modals";
import { PlayerAvatar } from "./ui/PlayerAvatar";
import { SeatPanel } from "./ui/SeatPanel";
import { TableIntro } from "./ui/TableIntro";
import { effectFromLog, type EffectSignal } from "./ui/effects";
import {
  HandTileButton,
  MeldRow,
  movedToEnd,
  RiverRow,
  TileVisual,
} from "./ui/TileFace";

const AI_DELAY_MS = 320;
const EFFECT_MS = 1500;

type BoardPosition = "top" | "right" | "bottom" | "left";

interface TableEffect extends EffectSignal {
  id: number;
}

function makeSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) || 1;
}

function offsetSeat(seat: Seat, offset: number): Seat {
  return (((seat + offset) % 4) + 4) % 4 as Seat;
}

/** 根据人类座位换算四个屏幕方向，方便特效和牌桌对齐。 */
function seatPosition(seat: Seat, humanSeat: Seat | null): BoardPosition {
  const relative = (seat - (humanSeat ?? 0) + 4) % 4;
  return (["bottom", "right", "top", "left"] as const)[relative as 0 | 1 | 2 | 3];
}

function actionForOption(option: {
  type: "peng" | "gang" | "chi";
  tiles?: TileId[];
}): HumanAction {
  if (option.type === "peng") return { type: "peng" };
  if (option.type === "gang") return { type: "gang" };
  return { type: "chi", tiles: option.tiles ?? [] };
}

export default function App() {
  const [state, setState] = useState<GameState | null>(null);
  const [resumePrompt, setResumePrompt] = useState<GameState | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => loadDifficulty());
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [selectedTile, setSelectedTile] = useState<TileId | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [intro, setIntro] = useState(false);
  const [effect, setEffect] = useState<TableEffect | null>(null);
  const [resultReady, setResultReady] = useState(false);
  const logCursor = useRef<number | null>(null);
  const effectId = useRef(0);
  const tingHandKey = useRef<string | null>(null);

  useEffect(() => {
    const saved = loadSavedGame();
    if (saved) {
      setResumePrompt(saved);
      return;
    }
    const next = createGame({ difficulty: loadDifficulty() });
    logCursor.current = next.log[next.log.length - 1]?.id ?? null;
    setState(next);
    setIntro(true);
  }, []);

  useEffect(() => {
    if (!state) return;
    if (state.phase === "ended" || state.result) clearSavedGame();
    else saveGame(state);
  }, [state]);

  useEffect(() => {
    mahjongAudio.setSettings(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  // 只对“本帧新增的日志”播放声音和识别动作特效，重载存档/回大厅不重播整个牌谱。
  useEffect(() => {
    if (!state) return;
    const lastId = state.log[state.log.length - 1]?.id ?? 0;
    const previous = logCursor.current;
    logCursor.current = lastId;
    if (previous === null) return;
    const fresh = state.log.filter((entry) => entry.id > previous);
    if (fresh.length === 0) return;

    if (audioSettings.sfx) {
      if (fresh.some((entry) => entry.tone === "win")) mahjongAudio.play("win");
      else if (fresh.some((entry) => /碰|吃|杠/.test(entry.text))) mahjongAudio.play("claim");
      else if (fresh.some((entry) => entry.text.includes("打出"))) mahjongAudio.play("tile");
    }

    if (intro) return;
    let latest: EffectSignal | null = null;
    for (const entry of fresh) {
      const signal = effectFromLog(entry, state.players);
      if (signal) latest = signal;
    }
    if (latest) {
      effectId.current += 1;
      setEffect({ ...latest, id: effectId.current });
    }
  }, [state, audioSettings.sfx, intro]);

  // 一次性动作特效：约 1.5 秒后自动消失，新特效会直接替换旧的。
  useEffect(() => {
    if (!effect) return;
    const timer = window.setTimeout(() => {
      setEffect((current) => (current?.id === effect.id ? null : current));
    }, EFFECT_MS);
    return () => window.clearTimeout(timer);
  }, [effect]);

  // 和牌/流局先看动作特效，约 1.5 秒后再弹出结算面板，避免大字压在表格上。
  useEffect(() => {
    const ended = Boolean(state?.phase === "ended" && state.result);
    if (!ended || intro) {
      setResultReady(false);
      return;
    }
    const timer = window.setTimeout(() => setResultReady(true), EFFECT_MS);
    return () => window.clearTimeout(timer);
  }, [state?.phase, state?.result, intro]);

  // 给电脑留出可见的思考间隔；开局掷骰/发牌期间暂停行动。
  useEffect(() => {
    if (!state || intro || state.phase !== "discard" || state.pending || state.result) return;
    const player = state.players[state.current];
    if (!player || player.isHuman) return;
    const timer = window.setTimeout(() => {
      setState((previous) => {
        if (!previous) return previous;
        const next = aiStep(previous);
        return next === previous ? previous : next;
      });
    }, AI_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, intro]);

  useEffect(() => {
    setSelectedTile(null);
  }, [state]);

  const modalOpen = Boolean(
    intro ||
      resumePrompt ||
      settingsOpen ||
      confirmNew ||
      (state && state.phase === "ended" && state.result),
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = modalOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [modalOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (settingsOpen) setSettingsOpen(false);
        else if (confirmNew) setConfirmNew(false);
        else if (intro) setIntro(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, confirmNew, intro]);

  const humanSeat = state ? getHumanSeat(state) : null;
  const human = state && humanSeat !== null ? state.players[humanSeat] : null;
  const humanWind = state && humanSeat !== null ? seatWind(humanSeat, state.dealer) : 0;
  const roundWind = state?.roundWind ?? 0;
  const bottomSeat = (humanSeat ?? 0) as Seat;
  const rightSeat = offsetSeat(bottomSeat, 1);
  const topSeat = offsetSeat(bottomSeat, 2);
  const leftSeat = offsetSeat(bottomSeat, 3);
  const humanTurn = Boolean(
    state &&
      humanSeat !== null &&
      state.phase === "discard" &&
      state.current === humanSeat &&
      !state.result,
  );
  const pending = state?.pending ?? null;
  const selfWin = useMemo(
    () => (state && humanTurn && humanSeat !== null ? getSelfWin(state, humanSeat) : null),
    [state, humanTurn, humanSeat],
  );
  const selfKongs = useMemo(
    () => (state && humanTurn && humanSeat !== null ? getSelfKongOptions(state, humanSeat) : []),
    [state, humanTurn, humanSeat],
  );

  // 国标麻将没有报听/立直，这里只根据人类手牌形状提示“听牌”，不计入八番判定。
  const tenpai = useMemo(() => {
    if (!state || !human || state.result || state.phase !== "discard") return false;
    if (human.hand.length % 3 !== 1) return false;
    return shantenOf(human.hand, human.melds) === 0;
  }, [state, human]);

  useEffect(() => {
    if (!state || !human || humanSeat === null || intro || !tenpai) return;
    const key = `${state.seed}:${state.handNumber}`;
    if (tingHandKey.current === key) return;
    tingHandKey.current = key;
    effectId.current += 1;
    setEffect({
      id: effectId.current,
      kind: "ting",
      word: "听",
      sub: "听牌",
      actor: human.name,
      seat: humanSeat,
    });
  }, [state, human, humanSeat, intro, tenpai]);

  const selected =
    selectedTile && human && human.hand.includes(selectedTile) ? selectedTile : null;
  const handTiles = human ? movedToEnd(human.hand, state?.drawnTile ?? null) : [];
  const currentPlayer = state ? state.players[state.current] : null;
  const isDesktop = isTauriRuntime();

  const startNewGame = () => {
    const next = state
      ? resetToNewGame(state, makeSeed())
      : createGame({ seed: makeSeed(), difficulty });
    clearSavedGame();
    logCursor.current = null;
    tingHandKey.current = null;
    setState(next);
    setResumePrompt(null);
    setConfirmNew(false);
    setSelectedTile(null);
    setShowLog(false);
    setEffect(null);
    setResultReady(false);
    setIntro(true);
  };

  const resumeGame = () => {
    if (!resumePrompt) return;
    logCursor.current = null;
    setDifficulty(resumePrompt.difficulty);
    saveDifficulty(resumePrompt.difficulty);
    setState(resumePrompt);
    setResumePrompt(null);
    setEffect(null);
    setResultReady(false);
    setIntro(false);
  };

  const nextHand = () => {
    if (!state) return;
    const next = createNextHand(state, { seed: makeSeed() });
    logCursor.current = null;
    tingHandKey.current = null;
    setState(next);
    setSelectedTile(null);
    setShowLog(false);
    setEffect(null);
    setResultReady(false);
    setIntro(true);
  };

  const changeDifficulty = (nextDifficulty: Difficulty) => {
    setDifficulty(nextDifficulty);
    saveDifficulty(nextDifficulty);
    setState((previous) =>
      previous ? { ...previous, difficulty: nextDifficulty } : previous,
    );
  };

  const toggleSfx = () => {
    setAudioSettings((previous) => {
      const next = { ...previous, sfx: !previous.sfx };
      saveAudioSettings(next);
      return next;
    });
  };

  const toggleBgm = () => {
    setAudioSettings((previous) => {
      const next = { ...previous, bgm: !previous.bgm };
      saveAudioSettings(next);
      return next;
    });
  };

  const handleSelect = (tile: TileId) => {
    if (!humanTurn || intro) return;
    setSelectedTile((previous) => (previous === tile ? null : tile));
  };

  const handleDiscard = (tile: TileId) => {
    if (!state || !humanTurn || humanSeat === null || intro) return;
    const next = discardTile(state, tile);
    if (next === state) return;
    setState(next);
    setSelectedTile(null);
  };

  const handleHumanAction = (action: HumanAction) => {
    if (!state || intro) return;
    const next = respondHuman(state, action);
    if (next === state) return;
    setState(next);
  };

  const handleWin = () => {
    if (!state || humanSeat === null || intro) return;
    const next = declareWin(state, humanSeat);
    if (next === state) return;
    setState(next);
  };

  const handleKong = (option: Parameters<typeof declareSelfKong>[1]) => {
    if (!state || intro) return;
    const next = declareSelfKong(state, option);
    if (next === state) return;
    setState(next);
    setSelectedTile(null);
  };

  const statusText = state
    ? state.result
      ? "本局结束"
      : pending
        ? pending.kind === "robbed-kong"
          ? "等待你决定是否抢杠和"
          : "等待你决定是否鸣牌"
        : state.phase === "discard"
          ? humanTurn
            ? "轮到你出牌"
            : `${currentPlayer?.name ?? "电脑"} 出牌中`
          : "正在结算"
    : "";

  const effectPosition = effect?.seat !== null && effect?.seat !== undefined
    ? seatPosition(effect.seat, humanSeat)
    : null;

  return (
    <div className="mj-app" data-testid="app">
      <header className="mj-topbar">
        <div className="mj-topbar__left">
          {!isDesktop && (
            <a className="mj-back" href="../" aria-label="返回棋牌大厅">
              ← 大厅
            </a>
          )}
          <div>
            <h1>国标麻将</h1>
            <p className="mj-subtitle">八番起和 · 截和制 · 单机四人</p>
          </div>
        </div>
        <div className="mj-topbar__meta" aria-live="polite">
          {state && (
            <>
              <span>圈风{windName(roundWind)}</span>
              <span>你{windName(humanWind)}家</span>
              <span>牌墙 {state.wall.length}</span>
            </>
          )}
        </div>
        <div className="mj-topbar__buttons">
          <button
            type="button"
            className={`mj-btn mj-btn--small ${audioSettings.bgm ? "is-on" : ""}`}
            aria-label="背景音乐开关"
            aria-pressed={audioSettings.bgm}
            onClick={toggleBgm}
            data-audio="bgm"
          >
            音乐 {audioSettings.bgm ? "开" : "关"}
          </button>
          <button
            type="button"
            className={`mj-btn mj-btn--small ${audioSettings.sfx ? "is-on" : ""}`}
            aria-label="音效开关"
            aria-pressed={audioSettings.sfx}
            onClick={toggleSfx}
            data-audio="sfx"
          >
            音效 {audioSettings.sfx ? "开" : "关"}
          </button>
          <button
            type="button"
            className="mj-btn mj-btn--small"
            onClick={() => setSettingsOpen(true)}
            data-action="settings"
          >
            设置
          </button>
          <button
            type="button"
            className="mj-btn mj-btn--small"
            onClick={() => {
              if (state && state.phase !== "ended") setConfirmNew(true);
              else startNewGame();
            }}
            data-action="new-game"
          >
            新局
          </button>
        </div>
      </header>

      {state ? (
        <main className="mj-main">
          <div className="mj-board" data-testid="board">
            <div className="mj-board__top">
              <SeatPanel state={state} seat={topSeat} position="top" />
            </div>
            <div className="mj-board__left">
              <SeatPanel state={state} seat={leftSeat} position="left" />
            </div>

            <section className="mj-center" aria-label="牌桌信息" data-testid="center">
              <div className="mj-compass" aria-hidden="true">
                <span className="mj-compass__wind mj-compass__wind--top">
                  {windName(seatWind(topSeat, state.dealer))}
                </span>
                <span className="mj-compass__wind mj-compass__wind--right">
                  {windName(seatWind(rightSeat, state.dealer))}
                </span>
                <span className="mj-compass__wind mj-compass__wind--bottom">
                  {windName(seatWind(bottomSeat, state.dealer))}
                </span>
                <span className="mj-compass__wind mj-compass__wind--left">
                  {windName(seatWind(leftSeat, state.dealer))}
                </span>
                <span className="mj-compass__core">{windName(roundWind)}</span>
              </div>
              <div className="mj-center__status">
                <span className="mj-center__round">
                  圈风{windName(roundWind)} · 你{windName(humanWind)}家
                </span>
                <strong>{statusText}</strong>
              </div>
              <div className="mj-center__wall">
                <span className="mj-center__label">牌墙</span>
                <strong>{state.wall.length}</strong>
                <span className="mj-center__unit">张</span>
              </div>
              <div className="mj-center__last">
                <span className="mj-center__label">最近出牌</span>
                {state.lastDiscard ? (
                  <>
                    <TileVisual tile={state.lastDiscard.tile} />
                    <span>{state.players[state.lastDiscard.seat].name} 打出</span>
                  </>
                ) : (
                  <span>—</span>
                )}
              </div>
              <button
                type="button"
                className="mj-btn mj-btn--small"
                onClick={() => setShowLog((value) => !value)}
                aria-expanded={showLog}
                data-action="toggle-log"
              >
                {showLog ? "收起牌谱" : "牌谱"}
              </button>
            </section>

            <div className="mj-board__right">
              <SeatPanel state={state} seat={rightSeat} position="right" />
            </div>

            <div className="mj-board__bottom">
              {human && humanSeat !== null ? (
                <section className="mj-human" aria-label="你的牌桌" data-testid="human-area">
                  <div className="mj-human__head">
                    <PlayerAvatar
                      characterId={human.characterId}
                      name={human.name}
                      isHuman
                      wind={humanWind}
                      active={humanTurn}
                      size="md"
                    />
                    <div className="mj-human__identity">
                      <div className="mj-human__name">
                        <strong>你</strong>
                        {human.characterId && (
                          <span className="mj-human__character">
                            {characterName(human.characterId)}
                          </span>
                        )}
                        {state.dealer === humanSeat && <span className="mj-badge">庄</span>}
                        {humanTurn && <span className="mj-turn-tag">出牌中</span>}
                        {tenpai && (
                          <span className="mj-tenpai" data-testid="tenpai">
                            听牌
                          </span>
                        )}
                      </div>
                      <div className="mj-human__meta">
                        <span>{windName(humanWind)}家</span>
                        <span>{human.score} 分</span>
                        {human.flowers.length > 0 && (
                          <span
                            className="mj-human__flowers"
                            title={human.flowers.map((tile) => tileName(tile)).join("、")}
                          >
                            花牌 {human.flowers.map((tile) => tileName(tile)).join("、")}
                          </span>
                        )}
                        {state.drawnTile && (
                          <span className="mj-drawn-tag">刚摸 {tileName(state.drawnTile)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {human.melds.length > 0 && <MeldRow melds={human.melds} />}
                  <RiverRow
                    tiles={human.discards}
                    label="你的牌河"
                    latestPosition="bottom"
                  />

                  <div className="mj-hand-head">
                    <span>你的手牌</span>
                    <span>{human.hand.length} 张</span>
                    <span className="mj-hand-head__hint">点选后按「打出」，或把牌向上拖出</span>
                  </div>
                  <div className="mj-hand" data-testid="hand" aria-label="你的手牌">
                    {handTiles.map((tile, index) => {
                      const drawn = Boolean(
                        state.drawnTile &&
                          index === handTiles.length - 1 &&
                          tile === state.drawnTile,
                      );
                      return (
                        <HandTileButton
                          key={`${tile}-${index}`}
                          tile={tile}
                          selected={selected === tile}
                          drawn={drawn}
                          canDiscard={humanTurn}
                          onSelect={handleSelect}
                          onDiscard={handleDiscard}
                        />
                      );
                    })}
                  </div>

                  <div className="mj-actions" data-testid="action-bar" aria-live="polite">
                    {pending ? (
                      <>
                        <span className="mj-actions__title">
                          {state.players[pending.fromSeat].name}{" "}
                          {pending.kind === "robbed-kong" ? "补杠" : "打出"}{" "}
                          <strong>{tileName(pending.tile)}</strong>
                        </span>
                        {pending.canHu && (
                          <button
                            type="button"
                            className="mj-btn mj-btn--primary"
                            onClick={() => handleHumanAction({ type: "hu" })}
                            data-action="hu"
                          >
                            胡
                          </button>
                        )}
                        {pending.options.map((option, index) => (
                          <button
                            key={`${option.type}-${index}`}
                            type="button"
                            className="mj-btn"
                            onClick={() => handleHumanAction(actionForOption(option))}
                            data-action={option.type}
                          >
                            {option.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="mj-btn mj-btn--ghost"
                          onClick={() => handleHumanAction({ type: "pass" })}
                          data-action="pass"
                        >
                          过
                        </button>
                        {pending.aiHuSeats.length > 0 && (
                          <span className="mj-actions__hint">
                            截和制：过牌后 {state.players[pending.aiHuSeats[0]].name} 和牌
                          </span>
                        )}
                      </>
                    ) : humanTurn ? (
                      <>
                        {selfWin && (
                          <button
                            type="button"
                            className="mj-btn mj-btn--primary"
                            onClick={handleWin}
                            data-action="hu"
                          >
                            胡（{selfWin.totalFan} 番）
                          </button>
                        )}
                        {selfKongs.map((option) => (
                          <button
                            key={`${option.type}-${option.tile}-${option.meldId ?? ""}`}
                            type="button"
                            className="mj-btn"
                            onClick={() => handleKong(option)}
                            data-action="self-kong"
                          >
                            {option.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="mj-btn mj-btn--primary"
                          disabled={!selected}
                          onClick={() => selected && handleDiscard(selected)}
                          data-action="discard"
                        >
                          {selected ? `打出 ${tileName(selected)}` : "打出"}
                        </button>
                        {selfWin && (
                          <span className="mj-actions__hint">也可以不胡，继续打牌</span>
                        )}
                      </>
                    ) : !state.result ? (
                      <span className="mj-thinking">
                        {currentPlayer?.name ?? "电脑"} 思考中…
                      </span>
                    ) : null}
                  </div>
                </section>
              ) : (
                <section className="mj-human mj-human--empty" aria-label="牌桌">
                  <span>观察模式</span>
                </section>
              )}
            </div>
          </div>

          {showLog && (
            <section className="mj-log" aria-label="最近牌谱">
              <ol>
                {state.log
                  .slice(-12)
                  .reverse()
                  .map((entry) => (
                    <li key={entry.id} className={`mj-log__${entry.tone ?? "normal"}`}>
                      {entry.text}
                    </li>
                  ))}
              </ol>
            </section>
          )}
        </main>
      ) : (
        <main className="mj-main mj-main--loading">
          <div className="mj-loading">正在摆牌…</div>
        </main>
      )}

      {state && intro && <TableIntro state={state} onDone={() => setIntro(false)} />}

      {effect && (
        <div
          key={effect.id}
          className={`mj-effect mj-effect--${effect.kind} ${
            effectPosition ? `mj-effect--${effectPosition}` : "mj-effect--center"
          }`}
          data-testid="effect"
          data-kind={effect.kind}
          role="status"
          aria-live="assertive"
          aria-atomic="true"
        >
          <span className="mj-effect__burst" aria-hidden="true" />
          {effect.actor && <span className="mj-effect__actor">{effect.actor}</span>}
          <span className="mj-effect__word">{effect.word}</span>
          <span className="mj-effect__sub">{effect.sub}</span>
        </div>
      )}

      {resumePrompt && (
        <ResumeModal
          state={resumePrompt}
          onResume={resumeGame}
          onNewGame={startNewGame}
        />
      )}
      {confirmNew && <ConfirmNewModal onCancel={() => setConfirmNew(false)} onConfirm={startNewGame} />}
      {settingsOpen && (
        <SettingsModal
          difficulty={difficulty}
          audioSettings={audioSettings}
          onDifficultyChange={changeDifficulty}
          onToggleBgm={toggleBgm}
          onToggleSfx={toggleSfx}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {resultReady && state?.phase === "ended" && state.result && (
        <ResultModal state={state} onNext={nextHand} onReset={startNewGame} />
      )}
    </div>
  );
}
