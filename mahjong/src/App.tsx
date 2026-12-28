import { useEffect, useMemo, useRef, useState } from "react";
import { aiStep } from "./ai/ai";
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
import {
  seatWind,
  tileName,
  windName,
  type TileId,
} from "./core/tiles";
import type { Difficulty, GameState, HumanAction } from "./core/types";
import { clearSavedGame, loadSavedGame, saveGame } from "./persistence";
import { isTauriRuntime } from "./runtime";
import { loadDifficulty, saveDifficulty } from "./settings";
import { ConfirmNewModal, ResumeModal, ResultModal, SettingsModal } from "./ui/Modals";
import { PlayerPanel } from "./ui/PlayerPanel";
import {
  HandTileButton,
  MeldRow,
  movedToEnd,
  RiverRow,
  TileVisual,
} from "./ui/TileFace";

const AI_DELAY_MS = 320;

function makeSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) || 1;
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
  const logCursor = useRef<number | null>(null);

  useEffect(() => {
    const saved = loadSavedGame();
    if (saved) {
      setResumePrompt(saved);
      return;
    }
    const next = createGame({ difficulty: loadDifficulty() });
    logCursor.current = next.log[next.log.length - 1]?.id ?? null;
    setState(next);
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

  // 只对“本帧新增的日志”播放声音，重载存档/回大厅不重播整个牌谱。
  useEffect(() => {
    if (!state) return;
    const lastId = state.log[state.log.length - 1]?.id ?? 0;
    const previous = logCursor.current;
    logCursor.current = lastId;
    if (previous === null || !audioSettings.sfx) return;
    const fresh = state.log.filter((entry) => entry.id > previous);
    if (fresh.length === 0) return;
    if (fresh.some((entry) => entry.tone === "win")) mahjongAudio.play("win");
    else if (fresh.some((entry) => /碰|吃|杠/.test(entry.text))) mahjongAudio.play("claim");
    else if (fresh.some((entry) => entry.text.includes("打出"))) mahjongAudio.play("tile");
  }, [state, audioSettings.sfx]);

  // 给电脑留出可见的思考间隔，同时用 setTimeout 把主线程让给触控和绘制。
  useEffect(() => {
    if (!state || state.phase !== "discard" || state.pending || state.result) return;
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
  }, [state]);

  useEffect(() => {
    setSelectedTile(null);
  }, [state]);

  const modalOpen = Boolean(
    resumePrompt || settingsOpen || confirmNew || (state && state.phase === "ended" && state.result),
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
      if (event.key !== "Escape") return;
      if (settingsOpen) setSettingsOpen(false);
      else if (confirmNew) setConfirmNew(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, confirmNew]);

  const humanSeat = state ? getHumanSeat(state) : null;
  const human = state && humanSeat !== null ? state.players[humanSeat] : null;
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

  const selected =
    selectedTile && human && human.hand.includes(selectedTile) ? selectedTile : null;
  const handTiles = human ? movedToEnd(human.hand, state?.drawnTile ?? null) : [];
  const currentPlayer = state ? state.players[state.current] : null;
  const isDesktop = isTauriRuntime();
  const opponentOrder =
    humanSeat === null
      ? []
      : [((humanSeat + 3) % 4) as 0 | 1 | 2 | 3, ((humanSeat + 2) % 4) as 0 | 1 | 2 | 3, ((humanSeat + 1) % 4) as 0 | 1 | 2 | 3];

  const startNewGame = () => {
    const next = state
      ? resetToNewGame(state, makeSeed())
      : createGame({ seed: makeSeed(), difficulty });
    clearSavedGame();
    logCursor.current = null;
    setState(next);
    setResumePrompt(null);
    setConfirmNew(false);
    setSelectedTile(null);
    setShowLog(false);
  };

  const resumeGame = () => {
    if (!resumePrompt) return;
    logCursor.current = null;
    setDifficulty(resumePrompt.difficulty);
    saveDifficulty(resumePrompt.difficulty);
    setState(resumePrompt);
    setResumePrompt(null);
  };

  const nextHand = () => {
    if (!state) return;
    const next = createNextHand(state, { seed: makeSeed() });
    logCursor.current = null;
    setState(next);
    setSelectedTile(null);
    setShowLog(false);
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
    if (!humanTurn) return;
    setSelectedTile((previous) => (previous === tile ? null : tile));
  };

  const handleDiscard = (tile: TileId) => {
    if (!state || !humanTurn || humanSeat === null) return;
    const next = discardTile(state, tile);
    if (next === state) return;
    setState(next);
    setSelectedTile(null);
  };

  const handleHumanAction = (action: HumanAction) => {
    if (!state) return;
    const next = respondHuman(state, action);
    if (next === state) return;
    setState(next);
  };

  const handleWin = () => {
    if (!state || humanSeat === null) return;
    const next = declareWin(state, humanSeat);
    if (next === state) return;
    setState(next);
  };

  const handleKong = (option: Parameters<typeof declareSelfKong>[1]) => {
    if (!state) return;
    const next = declareSelfKong(state, option);
    if (next === state) return;
    setState(next);
    setSelectedTile(null);
  };

  const humanWind = state && humanSeat !== null ? seatWind(humanSeat, state.dealer) : 0;
  const roundWind = state?.roundWind ?? 0;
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
          <section className="mj-opponents" aria-label="其余三家">
            {opponentOrder.map((seat, index) => (
              <PlayerPanel
                key={seat}
                state={state}
                seat={seat}
                relation={3 - index}
              />
            ))}
          </section>

          <section className="mj-center" aria-label="牌桌信息" data-testid="center">
            <div className="mj-center__wall">
              <span className="mj-center__label">牌墙</span>
              <strong>{state.wall.length}</strong>
              <span className="mj-center__unit">张</span>
            </div>
            <div className="mj-center__status">
              <span className="mj-center__round">
                圈风{windName(roundWind)} · 你{windName(humanWind)}家
              </span>
              <strong>{statusText}</strong>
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

          <section className="mj-human" aria-label="你的牌桌" data-testid="human-area">
            <div className="mj-human__head">
              <span className={`mj-wind mj-wind--${humanWind}`} aria-label={`${windName(humanWind)}家`}>
                {windName(humanWind)}
              </span>
              <strong>{human?.name ?? "你"}</strong>
              {state.dealer === humanSeat && <span className="mj-badge">庄</span>}
              <span className="mj-human__score">{human?.score ?? 0} 分</span>
              {human && human.flowers.length > 0 && (
                <span className="mj-human__flowers">
                  花牌 {human.flowers.map((tile) => tileName(tile)).join("、")}
                </span>
              )}
              {state.drawnTile && <span className="mj-drawn-tag">刚摸到 {tileName(state.drawnTile)}</span>}
            </div>

            {human && <MeldRow melds={human.melds} />}
            <div className="mj-river-row">
              <span className="mj-river-row__label">你的牌河</span>
              <RiverRow tiles={human?.discards ?? []} label="你的牌河" />
            </div>

            <div className="mj-hand-head">
              <span>你的手牌</span>
              <span>{human?.hand.length ?? 0} 张</span>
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
        </main>
      ) : (
        <main className="mj-main mj-main--loading">
          <div className="mj-loading">正在摆牌…</div>
        </main>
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
      {state?.phase === "ended" && state.result && (
        <ResultModal state={state} onNext={nextHand} onReset={startNewGame} />
      )}
    </div>
  );
}
