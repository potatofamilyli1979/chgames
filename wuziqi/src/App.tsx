import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board } from "./ui/Board";
import { QingchuangBackdrop } from "./ui/QingchuangBackdrop";
import {
  RapfiClient,
  type EngineProgress,
  type EngineStatus,
} from "./ai/rapfiClient";
import { findFallbackMove } from "./ai/fallback";
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_OPTIONS,
  difficultyOption,
  type Difficulty,
} from "./ai/difficulty";
import { wuziqiAudio } from "./audio/audio";
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from "./audio/settings";
import { vertexLabel } from "./core/coords";
import {
  colorName,
  createGame,
  IllegalMoveError,
  playMove,
  resignGame,
} from "./core/game";
import { humanTurn, undoForMode } from "./core/session";
import {
  BLACK,
  WHITE,
  type GameResult,
  type GameState,
} from "./core/types";
import type { Mode } from "./mode";
import { isTauriRuntime } from "./runtime";

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => void;
}

function resultHeadline(result: GameResult): string {
  if (result.method === "resign") {
    return result.winner ? `${colorName(result.winner)}中盘胜` : "中盘结束";
  }
  if (result.method === "draw") return "和棋";
  return result.winner ? `${colorName(result.winner)}五连获胜` : "对局结束";
}

function resultMethodText(state: GameState): string {
  const result = state.result;
  if (!result) return "";
  if (result.method === "five") return `无禁手 · 五子连珠 · 共 ${state.moves.length} 手`;
  if (result.method === "resign") return "中盘认输，不数子。";
  return "棋盘已满，双方和棋。";
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function lastMoveText(state: GameState): string {
  if (state.result?.method === "resign") {
    return state.resignedBy ? `${colorName(state.resignedBy)}认输` : "中盘认输";
  }
  const last = state.moves[state.moves.length - 1];
  if (!last) return "尚未落子";
  return `${colorName(last.color)} ${vertexLabel(last.vertex, state.size)}`;
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createGame());
  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [thinking, setThinking] = useState(false);
  const [aiPaused, setAiPaused] = useState(false);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
  const [engineProgress, setEngineProgress] = useState<EngineProgress | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<"rapfi" | "fallback" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    loadAudioSettings(),
  );
  const [resultDismissed, setResultDismissed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);

  const gameRef = useRef(game);
  gameRef.current = game;
  const clientRef = useRef<RapfiClient | null>(null);
  const isTauri = useMemo(() => isTauriRuntime(), []);

  const handleEngineStatus = useCallback((status: EngineStatus) => {
    setEngineStatus(status);
    if (status !== "loading") setEngineProgress(null);
  }, []);
  const handleEngineProgress = useCallback((progress: EngineProgress) => {
    setEngineProgress(progress);
  }, []);
  const getClient = useCallback((): RapfiClient => {
    if (!clientRef.current) {
      clientRef.current = new RapfiClient({
        onStatus: handleEngineStatus,
        onProgress: handleEngineProgress,
      });
    }
    return clientRef.current;
  }, [handleEngineStatus, handleEngineProgress]);
  const cancelEngine = useCallback(() => {
    clientRef.current?.cancel();
  }, []);

  useEffect(() => {
    wuziqiAudio.setSettings(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  useEffect(
    () => () => {
      clientRef.current?.cancel();
    },
    [],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      if (confirmRequest) {
        setConfirmRequest(null);
        return;
      }
      if (showSettings) {
        setShowSettings(false);
        return;
      }
      if (gameRef.current.phase === "ended" && !resultDismissed) setResultDismissed(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmRequest, resultDismissed, showSettings]);

  const applyGame = useCallback((next: GameState) => {
    const previousMoves = gameRef.current.moves.length;
    const addedMove = next.moves.length > previousMoves;
    setGame(next);
    setNotice(null);
    setResultDismissed(false);
    if (addedMove) wuziqiAudio.play("place");
    if (next.phase === "ended" && next.result) {
      if (next.result.method === "five") wuziqiAudio.play("win");
      else wuziqiAudio.play("end");
    }
  }, []);

  const startNewGame = useCallback(
    (nextMode: Mode, nextDifficulty: Difficulty) => {
      cancelEngine();
      setMode(nextMode);
      setDifficulty(nextDifficulty);
      setGame(createGame());
      setThinking(false);
      setAiPaused(false);
      setFallbackReason(null);
      setAiSource(null);
      setNotice(null);
      setResultDismissed(false);
      setConfirmRequest(null);
      setEngineStatus("idle");
      setEngineProgress(null);
    },
    [cancelEngine],
  );

  const requestNewGame = useCallback(() => {
    const current = gameRef.current;
    if (current.moves.length > 0 && current.phase !== "ended") {
      setConfirmRequest({
        title: "开始新局",
        message: "当前对局尚未结束，确定放弃并开始新局吗？",
        confirmLabel: "开始新局",
        run: () => startNewGame(mode, difficulty),
      });
    } else {
      startNewGame(mode, difficulty);
    }
  }, [difficulty, mode, startNewGame]);

  const selectMode = (nextMode: Mode): void => {
    if (nextMode === mode) return;
    const current = gameRef.current;
    const run = (): void => startNewGame(nextMode, difficulty);
    if (current.moves.length > 0 && current.phase !== "ended") {
      setConfirmRequest({
        title: "切换模式",
        message: "切换人机/双人模式会开始新局，当前对局尚未结束。",
        confirmLabel: "切换并新开",
        run,
      });
    } else {
      run();
    }
  };

  const selectDifficulty = (nextDifficulty: Difficulty): void => {
    if (nextDifficulty === difficulty) return;
    setDifficulty(nextDifficulty);
    setFallbackReason(null);
    setAiPaused(false);
    setNotice(null);
  };

  const handlePlay = useCallback(
    (vertex: number) => {
      const current = gameRef.current;
      if (!humanTurn(current, mode)) return;
      if (current.board[vertex] !== 0) {
        setNotice("此处已有棋子");
        return;
      }
      try {
        const next = playMove(current, vertex);
        setAiPaused(false);
        applyGame(next);
      } catch (error) {
        if (error instanceof IllegalMoveError) {
          setNotice(error.reason === "occupied" ? "此处已有棋子" : "当前不能落子");
        } else {
          setNotice("落子失败，请重试");
        }
      }
    },
    [applyGame, mode],
  );

  const handleUndo = useCallback(() => {
    const current = gameRef.current;
    if (current.phase === "ended" || current.past.length === 0) return;
    const next = undoForMode(current, mode);
    if (next === current) return;
    cancelEngine();
    setThinking(false);
    setAiPaused(false);
    setAiSource(null);
    setResultDismissed(false);
    setGame(next);
    setNotice("已悔棋");
  }, [cancelEngine, mode]);

  const handleCancelThinking = (): void => {
    if (!thinking) return;
    cancelEngine();
    setThinking(false);
    setAiPaused(true);
    setNotice("已取消电脑思考，点「让电脑继续」可接着下。");
  };

  const handleResumeThinking = (): void => {
    setAiPaused(false);
    setNotice(null);
  };

  const requestResign = (): void => {
    const current = gameRef.current;
    if (current.phase === "ended") return;
    const color = mode === "ai" ? BLACK : current.turn;
    setConfirmRequest({
      title: "认输",
      message: `${colorName(color)}确定认输吗？`,
      confirmLabel: "认输",
      run: () => {
        cancelEngine();
        setThinking(false);
        setAiPaused(false);
        const latest = gameRef.current;
        if (latest.phase === "ended") return;
        applyGame(resignGame(latest, color));
      },
    });
  };

  const toggleAudio = (key: keyof AudioSettings): void => {
    setAudioSettings((current) => ({ ...current, [key]: !current[key] }));
  };

  // 电脑走棋：只在人机模式、轮到白方且未被用户暂停时运行。
  useEffect(() => {
    if (mode !== "ai" || game.phase !== "playing" || game.turn !== WHITE || aiPaused) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    let settled = false;
    setThinking(true);
    const run = async (): Promise<void> => {
      let vertex: number | null = null;
      let source: "rapfi" | "fallback" = "rapfi";
      let failure: string | null = null;

      if (fallbackReason) {
        source = "fallback";
        vertex = findFallbackMove(game);
      } else {
        try {
          vertex = await getClient().requestMove(game, difficulty);
          if (cancelled) return;
        } catch (error) {
          if (cancelled) return;
          if (isAbortError(error)) {
            settled = true;
            setThinking(false);
            return;
          }
          failure = error instanceof Error ? error.message : String(error);
          getClient().cancel();
          source = "fallback";
          vertex = findFallbackMove(game);
        }
      }

      if (cancelled) return;

      const applyCandidate = (candidate: number | null, nextSource: "rapfi" | "fallback"): boolean => {
        if (candidate === null) return false;
        try {
          const next = playMove(game, candidate);
          settled = true;
          applyGame(next);
          setAiSource(nextSource);
          return true;
        } catch {
          return false;
        }
      };

      let applied = applyCandidate(vertex, source);
      if (!applied && source === "rapfi") {
        // 引擎给出的点没有通过规则校验：终止 Worker，再给本地简化 AI 一次机会。
        failure = failure ?? "引擎落点未通过规则校验";
        getClient().cancel();
        source = "fallback";
        vertex = findFallbackMove(game);
        applied = applyCandidate(vertex, "fallback");
      }
      if (!settled) settled = true;
      if (applied) {
        if (failure) setFallbackReason(failure);
      } else {
        setNotice("电脑无法落子，请悔棋或开始新局");
      }
      if (!cancelled) setThinking(false);
    };
    void run();
    return () => {
      cancelled = true;
      if (!settled) cancelEngine();
    };
  }, [
    aiPaused,
    applyGame,
    cancelEngine,
    difficulty,
    fallbackReason,
    game,
    getClient,
    mode,
  ]);

  const humanCanPlay = humanTurn(game, mode);
  const fallback = fallbackReason !== null;
  const resultDialogOpen =
    game.phase === "ended" && game.result !== null && !resultDismissed;
  const result = game.result;
  const lastText = lastMoveText(game);
  const difficultyInfo = difficultyOption(difficulty);
  const aiToMove = mode === "ai" && game.phase === "playing" && game.turn === WHITE;
  const phaseLabel =
    game.phase === "ended"
      ? "对局结束"
      : thinking
        ? "电脑思考中"
        : `${colorName(game.turn)}走棋`;
  const thinkingText = fallback
    ? "简化 AI 正在思考…"
    : engineStatus === "loading"
      ? `正在加载 Rapfi 引擎…${
          engineProgress && engineProgress.percent > 0
            ? ` ${Math.round(engineProgress.percent)}%`
            : ""
        }`
      : "电脑思考中…";
  const stageText = notice ?? (thinking ? thinkingText : phaseLabel);
  const engineLabel = fallback ? "fallback" : engineStatus;
  const engineBadgeText =
    mode === "local"
      ? "本地双人 · 未启用"
      : fallback
        ? "本地简化 AI"
        : engineStatus === "loading"
          ? "Rapfi 加载中…"
          : engineStatus === "error"
            ? "Rapfi 加载失败"
            : "Rapfi 0.44.01 · WASM 单线程";
  const difficultyEngineText =
    mode === "local"
      ? "本地双人"
      : fallback
        ? `${difficultyInfo.label}（本地简化 AI）`
        : `${difficultyInfo.label}（Rapfi 最多 ${difficultyInfo.timeMs} 毫秒）`;

  return (
    <div
      className="wuziqi-app"
      data-current-mode={mode}
      data-current-difficulty={difficulty}
      data-current-size={game.size}
      data-phase={game.phase}
      data-turn={game.turn === BLACK ? "black" : "white"}
      data-moves={game.moves.length}
      data-thinking={thinking ? "true" : "false"}
      data-ai-paused={aiPaused ? "true" : "false"}
      data-engine={engineLabel}
      data-fallback={fallback ? "true" : "false"}
      data-ai-source={aiSource ?? ""}
      aria-busy={thinking}
    >
      <QingchuangBackdrop />
      <div className="wuziqi-shell">
        <div className="wuziqi-rail">
          <header className="wuziqi-topbar">
            <div className="wuziqi-brand">
              <span className="wuziqi-seal" aria-hidden="true">
                五
              </span>
              <div className="wuziqi-brand-text">
                <h1>晴窗闲弈</h1>
                <p>五子连珠 · 无禁手</p>
                <p className="wuziqi-brand-state">{stageText}</p>
              </div>
            </div>
            <div className="wuziqi-controls">
              <div className="wuziqi-seg" role="group" aria-label="电脑难度">
                {DIFFICULTY_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    data-difficulty={option.id}
                    aria-pressed={difficulty === option.id}
                    onClick={() => selectDifficulty(option.id)}
                    title={option.detail}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="wuziqi-seg" role="group" aria-label="对局模式">
                <button
                  type="button"
                  data-mode="ai"
                  aria-pressed={mode === "ai"}
                  onClick={() => selectMode("ai")}
                  title="人机对战"
                >
                  人机
                </button>
                <button
                  type="button"
                  data-mode="local"
                  aria-pressed={mode === "local"}
                  onClick={() => selectMode("local")}
                  title="本地双人对弈"
                >
                  双人
                </button>
              </div>
            </div>
            <div className="wuziqi-tools">
              <button
                type="button"
                className={`wuziqi-audio-toggle${audioSettings.music ? " is-on" : ""}`}
                data-audio="music"
                aria-label="背景音乐"
                aria-pressed={audioSettings.music}
                title="背景音乐开关"
                onClick={() => toggleAudio("music")}
              >
                乐
              </button>
              <button
                type="button"
                className={`wuziqi-audio-toggle${audioSettings.sfx ? " is-on" : ""}`}
                data-audio="sfx"
                aria-label="落子音效"
                aria-pressed={audioSettings.sfx}
                title="落子音效开关"
                onClick={() => toggleAudio("sfx")}
              >
                效
              </button>
              <button
                type="button"
                className="wuziqi-tool-button"
                data-action="new-game"
                onClick={requestNewGame}
                title="开始新局"
              >
                新局
              </button>
              <button
                type="button"
                className="wuziqi-tool-button"
                data-action="settings"
                onClick={() => setShowSettings(true)}
                title="设置与规则"
              >
                设置
              </button>
              {!isTauri ? (
                <a className="wuziqi-lobby-link" href="../" title="返回棋牌大厅">
                  大厅
                </a>
              ) : null}
            </div>
          </header>

          <aside className="wuziqi-side">
            <section className="wuziqi-panel wuziqi-status" aria-label="对局状态">
              <div className="wuziqi-turn-row">
                <span
                  className={`wuziqi-turn-stone wuziqi-turn-stone--${
                    game.turn === BLACK ? "black" : "white"
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="wuziqi-turn-label">{phaseLabel}</p>
                  <p className="wuziqi-turn-sub">
                    {mode === "ai"
                      ? `你执黑，电脑执白 · ${difficultyInfo.label}`
                      : "本地双人 · 轮流落子"}
                  </p>
                </div>
              </div>
              <div className="wuziqi-players">
                <div
                  className={`wuziqi-player${
                    game.phase === "playing" && game.turn === BLACK ? " is-active" : ""
                  }`}
                >
                  <span className="wuziqi-stone-dot wuziqi-stone-dot--black" aria-hidden="true" />
                  <span className="wuziqi-player-name">
                    {mode === "ai" ? "黑方 · 你" : "黑方"}
                  </span>
                </div>
                <div
                  className={`wuziqi-player${
                    game.phase === "playing" && game.turn === WHITE ? " is-active" : ""
                  }`}
                >
                  <span className="wuziqi-stone-dot wuziqi-stone-dot--white" aria-hidden="true" />
                  <span className="wuziqi-player-name">
                    {mode === "ai" ? "白方 · 电脑" : "白方"}
                  </span>
                </div>
              </div>
              <div className="wuziqi-meta">
                <span>棋盘 {game.size} 路</span>
                <span>手数 {game.moves.length}</span>
                <span>无禁手</span>
              </div>
              {notice ? (
                <p className="wuziqi-notice" role="status">
                  {notice}
                </p>
              ) : null}
              {thinking ? (
                <div className="wuziqi-thinking" role="status">
                  <div className="wuziqi-thinking-head">
                    <span>{thinkingText}</span>
                    <button
                      type="button"
                      className="wuziqi-link-button"
                      data-action="cancel-ai"
                      onClick={handleCancelThinking}
                    >
                      取消思考
                    </button>
                  </div>
                  {engineStatus === "loading" && !fallback ? (
                    <div className="wuziqi-progress" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.max(4, engineProgress?.percent ?? 0)}%`,
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              {aiPaused && aiToMove ? (
                <div className="wuziqi-thinking">
                  <div className="wuziqi-thinking-head">
                    <span>已暂停电脑思考</span>
                    <button
                      type="button"
                      className="wuziqi-link-button"
                      data-action="resume-ai"
                      onClick={handleResumeThinking}
                    >
                      让电脑继续
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            <section className="wuziqi-panel wuziqi-actions-panel" aria-label="对局操作">
              <div className="wuziqi-actions">
                <button
                  type="button"
                  className="wuziqi-action"
                  data-action="undo"
                  onClick={handleUndo}
                  disabled={game.phase === "ended" || game.past.length === 0}
                  title="撤回上一手"
                >
                  悔棋
                </button>
                <button
                  type="button"
                  className="wuziqi-action wuziqi-action--danger"
                  data-action="resign"
                  onClick={requestResign}
                  disabled={game.phase === "ended"}
                  title="认输"
                >
                  认输
                </button>
              </div>
            </section>

            {game.phase === "ended" && result ? (
              <section className="wuziqi-panel wuziqi-result-summary" aria-label="对局结果">
                <p className="wuziqi-result-summary-title">{resultHeadline(result)}</p>
                <p className="wuziqi-result-summary-sub">{lastText}</p>
              </section>
            ) : null}

            <section className="wuziqi-panel wuziqi-info" aria-label="对局信息">
              <p>
                <span>最后一手</span>
                <strong>{lastText}</strong>
              </p>
              <p>
                <span>电脑棋手</span>
                <strong
                  className={`wuziqi-engine-badge${fallback ? " is-fallback" : ""}`}
                  title={fallbackReason ?? undefined}
                >
                  {engineBadgeText}
                </strong>
              </p>
              <p>
                <span>难度</span>
                <strong>{difficultyEngineText}</strong>
              </p>
              <p>
                <span>规则</span>
                <strong>无禁手 · 15 路</strong>
              </p>
              {fallback && mode === "ai" ? (
                <p className="wuziqi-fallback-hint">引擎降级：{fallbackReason}</p>
              ) : null}
            </section>
          </aside>
        </div>

        <main className="wuziqi-stage">
          <div className="wuziqi-stage-status" role="status" aria-live="polite">
            <span className="wuziqi-stage-text" title={stageText}>
              {stageText}
            </span>
            <span className="wuziqi-stage-tools">
              {thinking ? (
                <button
                  type="button"
                  className="wuziqi-stage-button"
                  data-action="cancel-ai-stage"
                  onClick={handleCancelThinking}
                >
                  取消
                </button>
              ) : null}
              {mode === "ai" && game.phase === "playing" ? (
                <span className="wuziqi-stage-engine">
                  {fallback ? "简化 AI" : "Rapfi · 离线"}
                </span>
              ) : null}
            </span>
            {thinking && engineStatus === "loading" && !fallback ? (
              <div className="wuziqi-stage-progress" aria-hidden="true">
                <span style={{ width: `${Math.max(4, engineProgress?.percent ?? 0)}%` }} />
              </div>
            ) : null}
          </div>
          <div className="wuziqi-board-wrap">
            <Board game={game} canPlay={humanCanPlay} onPlay={handlePlay} />
          </div>
        </main>
      </div>

      {showSettings ? (
        <div className="wuziqi-modal-backdrop" role="presentation">
          <div
            className="wuziqi-modal wuziqi-settings"
            role="dialog"
            aria-modal="true"
            aria-label="设置与规则"
          >
            <div className="wuziqi-modal-head">
              <h2>设置与规则</h2>
              <button
                type="button"
                className="wuziqi-modal-close"
                data-action="close-settings"
                onClick={() => setShowSettings(false)}
                aria-label="关闭设置"
              >
                ×
              </button>
            </div>
            <section>
              <h3>声音</h3>
              <div className="wuziqi-modal-audio">
                <button
                  type="button"
                  className={`wuziqi-setting-toggle${audioSettings.music ? " is-on" : ""}`}
                  aria-pressed={audioSettings.music}
                  onClick={() => toggleAudio("music")}
                >
                  背景音乐：{audioSettings.music ? "开" : "关"}
                </button>
                <button
                  type="button"
                  className={`wuziqi-setting-toggle${audioSettings.sfx ? " is-on" : ""}`}
                  aria-pressed={audioSettings.sfx}
                  onClick={() => toggleAudio("sfx")}
                >
                  落子音效：{audioSettings.sfx ? "开" : "关"}
                </button>
              </div>
            </section>
            <section>
              <h3>五子棋规则（无禁手）</h3>
              <ul>
                <li>15 路标准盘，黑方先手；横、竖、斜任意方向五子或以上连成一线即胜。</li>
                <li>无禁手（Freestyle）：不判三三、四四、长连禁手，长连同样算胜。</li>
                <li>棋盘填满且双方都没有五连时判和棋。</li>
                <li>人机模式你执黑、电脑执白；电脑思考时可取消，悔棋会撤回电脑上一手。</li>
              </ul>
            </section>
            <section>
              <h3>电脑棋手</h3>
              <p>
                Rapfi 0.44.01 classical 单线程 WASM（按需加载约 1.4MB，GPL-3.0-or-later，
                权重 CC0）。三档难度分别约 0.08 / 0.25 / 0.8 秒思考；只有搜索时间与深度不同。
                引擎不可用时自动降级本地简化 AI，着法仍由本项目规则层校验。
              </p>
            </section>
            <section>
              <h3>操作</h3>
              <ul>
                <li>点击最近交叉点落子；棋子上的数字是手数，最后一手有圈，五连以金线与金圈高亮。</li>
                <li>悔棋在本地双人撤回一手；人机模式撤回电脑应手与你的上一手。</li>
                <li>背景音乐《晴窗闲弈》首次点击或按键后开始循环播放，音乐与音效分别保存。</li>
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {confirmRequest ? (
        <div className="wuziqi-modal-backdrop" role="presentation">
          <div
            className="wuziqi-modal wuziqi-confirm"
            role="dialog"
            aria-modal="true"
            aria-label={confirmRequest.title}
          >
            <h2>{confirmRequest.title}</h2>
            <p>{confirmRequest.message}</p>
            <div className="wuziqi-modal-actions">
              <button
                type="button"
                className="wuziqi-action"
                data-confirm="no"
                onClick={() => setConfirmRequest(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="wuziqi-action wuziqi-action--primary"
                data-confirm="yes"
                onClick={() => {
                  const run = confirmRequest.run;
                  setConfirmRequest(null);
                  run();
                }}
              >
                {confirmRequest.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {resultDialogOpen && result ? (
        <div className="wuziqi-modal-backdrop" role="presentation">
          <div
            className="wuziqi-modal wuziqi-result"
            role="dialog"
            aria-modal="true"
            aria-label="对局结果"
          >
            <div
              className={`wuziqi-result-seal${
                result.winner === BLACK
                  ? " is-black"
                  : result.winner === WHITE
                    ? " is-white"
                    : ""
              }`}
              aria-hidden="true"
            >
              {result.winner === BLACK ? "黑" : result.winner === WHITE ? "白" : "和"}
            </div>
            <h2>对局结束</h2>
            <p className="wuziqi-result-headline">{resultHeadline(result)}</p>
            <p className="wuziqi-result-method">{resultMethodText(game)}</p>
            <div className="wuziqi-modal-actions">
              <button
                type="button"
                className="wuziqi-action"
                data-action="view-board"
                onClick={() => setResultDismissed(true)}
              >
                查看棋盘
              </button>
              <button
                type="button"
                className="wuziqi-action wuziqi-action--primary"
                data-action="rematch"
                onClick={() => startNewGame(mode, difficulty)}
              >
                再来一局
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
