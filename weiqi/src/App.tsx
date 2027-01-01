import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board, type CaptureEffect } from "./ui/Board";
import { InkBackdrop } from "./ui/InkBackdrop";
import {
  EngineError,
  GnuGoClient,
  type EngineProgress,
  type EngineStatus,
} from "./ai/gnugoClient";
import {
  KATAGO_DEFAULT_SIMS,
  KataGoClient,
  parseKataGoAction,
} from "./ai/katagoClient";
import { findFallbackMove } from "./ai/fallback";
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_OPTIONS,
  difficultyOption,
  type Difficulty,
} from "./ai/difficulty";
import { weiqiAudio } from "./audio/audio";
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from "./audio/settings";
import type { IllegalMoveReason } from "./core/board";
import { parseGtpMove, vertexLabel } from "./core/coords";
import {
  confirmScoring,
  createGame,
  IllegalMoveError,
  isLegalMove,
  playMove,
  resignGame,
  toggleDeadStone,
} from "./core/game";
import { computeScore } from "./core/scoring";
import { humanTurn, undoForMode } from "./core/session";
import {
  BOARD_SIZES,
  BLACK,
  DEFAULT_BOARD_SIZE,
  WHITE,
  type BoardSize,
  type Color,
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

function colorName(color: Color): string {
  return color === BLACK ? "黑方" : "白方";
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function resultHeadline(result: GameResult): string {
  if (result.method === "resign") {
    return result.winner ? `${colorName(result.winner)}中盘胜` : "中盘结束";
  }
  if (result.winner === null) return "和棋";
  return `${colorName(result.winner)}胜 ${formatNumber(Math.abs(result.margin))} 目`;
}

function illegalMessage(reason: IllegalMoveReason): string {
  switch (reason) {
    case "occupied":
      return "此处已有棋子";
    case "suicide":
      return "禁着：落子后自身无气（自杀）";
    case "superko":
      return "禁着：全局同形（劫争/超级劫）";
    case "phase":
      return "当前阶段不能落子";
    case "out-of-range":
      return "落点超出棋盘";
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function lastMoveText(state: GameState): string {
  const last = state.moves[state.moves.length - 1];
  if (!last) return "尚未落子";
  if (last.kind === "resign") return `${colorName(last.color)}认输`;
  if (last.kind === "pass") return `${colorName(last.color)}停一手`;
  if (last.vertex === null) return "尚未落子";
  const captured = last.captured.length > 0 ? `，提 ${last.captured.length} 子` : "";
  return `${colorName(last.color)} ${vertexLabel(last.vertex, state.size)}${captured}`;
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createGame(DEFAULT_BOARD_SIZE));
  const [size, setSize] = useState<BoardSize>(DEFAULT_BOARD_SIZE);
  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [thinking, setThinking] = useState(false);
  const [aiPaused, setAiPaused] = useState(false);
  const [gnugoStatus, setGnuGoStatus] = useState<EngineStatus>("idle");
  const [gnugoProgress, setGnuGoProgress] = useState<EngineProgress | null>(null);
  const [katagoStatus, setKataGoStatus] = useState<EngineStatus>("idle");
  const [katagoProgress, setKataGoProgress] = useState<EngineProgress | null>(null);
  const [engineFallback, setEngineFallback] = useState<string | null>(null);
  const [kataGoFallback, setKataGoFallback] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<"gnugo" | "katago" | "fallback" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [captureFx, setCaptureFx] = useState<CaptureEffect | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    loadAudioSettings(),
  );
  const [resultDismissed, setResultDismissed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);

  const gameRef = useRef(game);
  gameRef.current = game;
  const clientRef = useRef<GnuGoClient | null>(null);
  const kataGoClientRef = useRef<KataGoClient | null>(null);
  const captureTimerRef = useRef<number | null>(null);
  const captureFxIdRef = useRef(0);
  const isTauri = useMemo(() => isTauriRuntime(), []);

  const handleGnuGoStatus = useCallback((status: EngineStatus) => {
    setGnuGoStatus(status);
    if (status !== "loading") setGnuGoProgress(null);
  }, []);
  const handleGnuGoProgress = useCallback((progress: EngineProgress) => {
    setGnuGoProgress(progress);
  }, []);
  const handleKataGoStatus = useCallback((status: EngineStatus) => {
    setKataGoStatus(status);
    if (status !== "loading") setKataGoProgress(null);
  }, []);
  const handleKataGoProgress = useCallback((progress: EngineProgress) => {
    setKataGoProgress(progress);
  }, []);
  const getClient = useCallback((): GnuGoClient => {
    if (!clientRef.current) {
      clientRef.current = new GnuGoClient({
        onStatus: handleGnuGoStatus,
        onProgress: handleGnuGoProgress,
      });
    }
    return clientRef.current;
  }, [handleGnuGoStatus, handleGnuGoProgress]);
  const getKataGoClient = useCallback((): KataGoClient => {
    if (!kataGoClientRef.current) {
      kataGoClientRef.current = new KataGoClient({
        onStatus: handleKataGoStatus,
        onProgress: handleKataGoProgress,
      });
    }
    return kataGoClientRef.current;
  }, [handleKataGoStatus, handleKataGoProgress]);
  const cancelEngine = useCallback(() => {
    clientRef.current?.cancel();
    kataGoClientRef.current?.cancel();
  }, []);
  const clearCaptureTimer = useCallback(() => {
    if (captureTimerRef.current !== null) {
      window.clearTimeout(captureTimerRef.current);
      captureTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    weiqiAudio.setSettings(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  useEffect(
    () => () => {
      clientRef.current?.cancel();
      kataGoClientRef.current?.cancel();
      if (captureTimerRef.current !== null) window.clearTimeout(captureTimerRef.current);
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

  const applyGame = useCallback(
    (next: GameState) => {
      const last = next.moves[next.moves.length - 1];
      setGame(next);
      setNotice(null);
      setResultDismissed(false);
      clearCaptureTimer();
      if (last && last.kind === "move" && last.captured.length > 0) {
        const id = captureFxIdRef.current + 1;
        captureFxIdRef.current = id;
        setCaptureFx({
          id,
          color: last.color === BLACK ? WHITE : BLACK,
          vertices: last.captured,
        });
        captureTimerRef.current = window.setTimeout(() => {
          setCaptureFx((current) => (current && current.id === id ? null : current));
          captureTimerRef.current = null;
        }, 300);
        weiqiAudio.play("capture");
      } else {
        setCaptureFx(null);
        if (last?.kind === "pass") weiqiAudio.play("pass");
        else if (last?.kind === "move") weiqiAudio.play("place");
        else if (last?.kind === "resign") weiqiAudio.play("end");
      }
    },
    [clearCaptureTimer],
  );

  const startNewGame = useCallback(
    (nextSize: BoardSize, nextMode: Mode, nextDifficulty: Difficulty) => {
      cancelEngine();
      clearCaptureTimer();
      setCaptureFx(null);
      setSize(nextSize);
      setMode(nextMode);
      setDifficulty(nextDifficulty);
      setGame(createGame(nextSize));
      setThinking(false);
      setAiPaused(false);
      setEngineFallback(null);
      setKataGoFallback(null);
      setAiSource(null);
      setNotice(null);
      setResultDismissed(false);
      setConfirmRequest(null);
      setGnuGoStatus("idle");
      setGnuGoProgress(null);
      setKataGoStatus("idle");
      setKataGoProgress(null);
    },
    [cancelEngine, clearCaptureTimer],
  );

  const requestNewGame = useCallback(() => {
    const current = gameRef.current;
    if (current.moves.length > 0 && current.phase !== "ended") {
      setConfirmRequest({
        title: "开始新局",
        message: "当前对局尚未结束，确定放弃并开始新局吗？",
        confirmLabel: "开始新局",
        run: () => startNewGame(current.size, mode, difficulty),
      });
    } else {
      startNewGame(current.size, mode, difficulty);
    }
  }, [difficulty, mode, startNewGame]);

  const selectSize = (nextSize: BoardSize): void => {
    if (nextSize === size) return;
    const current = gameRef.current;
    const run = (): void => startNewGame(nextSize, mode, difficulty);
    if (current.moves.length > 0 && current.phase !== "ended") {
      setConfirmRequest({
        title: "更换棋盘",
        message: `切换到 ${nextSize} 路棋盘会开始新局，当前对局尚未结束。`,
        confirmLabel: "切换并新开",
        run,
      });
    } else {
      run();
    }
  };

  const selectMode = (nextMode: Mode): void => {
    if (nextMode === mode) return;
    const current = gameRef.current;
    const run = (): void => startNewGame(size, nextMode, difficulty);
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
    // 切换难度时，正在进行的搜索会被 AI 副作用清理取消并重新按新难度请求。
    setDifficulty(nextDifficulty);
    setAiPaused(false);
    setEngineFallback(null);
    if (difficultyOption(nextDifficulty).engine === "katago") setKataGoFallback(null);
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
        if (error instanceof IllegalMoveError) setNotice(illegalMessage(error.reason));
        else setNotice("落子失败，请重试");
      }
    },
    [applyGame, mode],
  );

  const handlePass = useCallback(() => {
    const current = gameRef.current;
    if (!humanTurn(current, mode)) return;
    setAiPaused(false);
    applyGame(playMove(current, null));
  }, [applyGame, mode]);

  const handleUndo = useCallback(() => {
    const current = gameRef.current;
    if (current.phase === "ended" || current.past.length === 0) return;
    const next = undoForMode(current, mode);
    if (next === current) return;
    cancelEngine();
    clearCaptureTimer();
    setCaptureFx(null);
    setThinking(false);
    setAiPaused(false);
    setResultDismissed(false);
    setGame(next);
    setNotice("已悔棋");
  }, [cancelEngine, clearCaptureTimer, mode]);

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

  const handleToggleDead = useCallback((vertex: number) => {
    const current = gameRef.current;
    if (current.phase !== "scoring") return;
    setGame(toggleDeadStone(current, vertex));
    setNotice(null);
  }, []);

  const handleConfirmScoring = (): void => {
    const current = gameRef.current;
    if (current.phase !== "scoring") return;
    setGame(confirmScoring(current));
    setResultDismissed(false);
    setNotice(null);
    weiqiAudio.play("end");
  };

  const handleResumeScoring = (): void => {
    const current = gameRef.current;
    if (current.phase !== "scoring") return;
    const next = undoForMode(current, mode);
    if (next === current) return;
    cancelEngine();
    clearCaptureTimer();
    setCaptureFx(null);
    setThinking(false);
    setAiPaused(false);
    setGame(next);
    setNotice("已撤回停一手，继续对局");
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
      let source: "gnugo" | "katago" | "fallback" = "fallback";
      let simplifiedFailure: string | null = null;
      let kataFailure: string | null = null;

      const tryGnuGo = async (): Promise<"ok" | "abort" | "fail"> => {
        try {
          const gtp = await getClient().requestMove(game, difficulty);
          if (cancelled) return "abort";
          const parsed = parseGtpMove(gtp, game.size);
          if (parsed?.kind === "move") {
            if (!isLegalMove(game, parsed.vertex)) {
              throw new EngineError(`引擎落点未通过规则校验：${gtp}`);
            }
            vertex = parsed.vertex;
          } else if (parsed?.kind === "pass") {
            vertex = null;
          } else if (parsed?.kind === "resign") {
            settled = true;
            applyGame(resignGame(game, WHITE));
            setAiSource("gnugo");
            if (kataFailure) setKataGoFallback(kataFailure);
            setThinking(false);
            return "ok";
          } else {
            throw new EngineError(`无法识别的引擎着法：${gtp}`);
          }
          source = "gnugo";
          return "ok";
        } catch (error) {
          if (cancelled) return "abort";
          if (isAbortError(error)) {
            settled = true;
            setThinking(false);
            return "abort";
          }
          simplifiedFailure = error instanceof Error ? error.message : String(error);
          getClient().cancel();
          return "fail";
        }
      };

      const tryKataGo = async (sims: number): Promise<"ok" | "abort" | "fail"> => {
        try {
          const result = await getKataGoClient().requestMove(game, sims);
          if (cancelled) return "abort";
          const parsed = parseKataGoAction(result.action, game.size);
          if (!parsed) throw new EngineError(`KataGo 返回了无效落点：${result.action}`);
          if (parsed.kind === "pass") {
            vertex = null;
          } else {
            if (!isLegalMove(game, parsed.vertex)) {
              throw new EngineError("KataGo 落点未通过规则校验");
            }
            vertex = parsed.vertex;
          }
          source = "katago";
          return "ok";
        } catch (error) {
          if (cancelled) return "abort";
          if (isAbortError(error)) {
            settled = true;
            setThinking(false);
            return "abort";
          }
          kataFailure = error instanceof Error ? error.message : String(error);
          getKataGoClient().cancel();
          setKataGoFallback(kataFailure);
          return "fail";
        }
      };

      if (engineFallback) {
        vertex = findFallbackMove(game);
        source = "fallback";
      } else {
        const option = difficultyOption(difficulty);
        let attempt: "ok" | "abort" | "fail" = "fail";
        if (option.engine === "katago" && !kataGoFallback) {
          attempt = await tryKataGo(option.sims ?? KATAGO_DEFAULT_SIMS);
          if (attempt === "abort") return;
        }
        if (attempt !== "ok") {
          attempt = await tryGnuGo();
          if (attempt === "abort") return;
        }
        if (attempt !== "ok") {
          source = "fallback";
          vertex = findFallbackMove(game);
        }
      }

      if (cancelled) return;
      if (settled) return;
      try {
        const next = playMove(game, vertex);
        settled = true;
        applyGame(next);
      } catch (error) {
        simplifiedFailure =
          simplifiedFailure ??
          (error instanceof Error ? error.message : "本地简化 AI 无法落子");
        settled = true;
        applyGame(playMove(game, null));
      }
      setAiSource(source);
      if (kataFailure) setKataGoFallback(kataFailure);
      if (source === "fallback" && simplifiedFailure) setEngineFallback(simplifiedFailure);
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
    engineFallback,
    game,
    getClient,
    getKataGoClient,
    mode,
  ]);

  const humanCanPlay = humanTurn(game, mode);
  const scoringEstimate = useMemo(
    () => (game.phase === "scoring" ? computeScore(game) : null),
    [game],
  );
  const finalEstimate = useMemo(
    () =>
      game.phase === "ended" && game.result?.method === "area" ? computeScore(game) : null,
    [game],
  );
  const territory =
    game.phase === "scoring"
      ? (scoringEstimate?.territory ?? null)
      : (finalEstimate?.territory ?? null);
  const resultDialogOpen =
    game.phase === "ended" && game.result !== null && !resultDismissed;
  const result = game.result;
  const lastText = lastMoveText(game);
  const difficultyInfo = difficultyOption(difficulty);
  const engineKind: "gnugo" | "katago" | "fallback" = engineFallback
    ? "fallback"
    : difficultyInfo.engine === "katago" && !kataGoFallback
      ? "katago"
      : "gnugo";
  const engineStatus: EngineStatus =
    engineKind === "katago" ? katagoStatus : engineKind === "gnugo" ? gnugoStatus : "idle";
  const engineProgress: EngineProgress | null =
    engineKind === "katago" ? katagoProgress : gnugoProgress;
  const difficultyEngineText = engineFallback
    ? `${difficultyInfo.label}（本地简化 AI）`
    : engineKind === "katago"
      ? `${difficultyInfo.label}（KataGo b10c128 · ${
          difficultyInfo.sims ?? KATAGO_DEFAULT_SIMS
        } 次模拟）`
      : difficultyInfo.engine === "katago"
        ? `${difficultyInfo.label}（已降级 GNU Go ${difficultyInfo.level} 级）`
        : `${difficultyInfo.label}（GNU Go ${difficultyInfo.level} 级）`;
  const engineBadgeText = engineFallback
    ? "本地简化 AI"
    : engineStatus === "loading"
      ? engineKind === "katago"
        ? "KataGo 加载中…"
        : "GNU Go 加载中…"
      : engineKind === "katago"
        ? "KataGo b10c128 · WASM 单线程"
        : "GNU Go 3.8.1 · 离线";
  const aiToMove = mode === "ai" && game.phase === "playing" && game.turn === WHITE;
  const engineLabel = engineFallback
    ? "simplified"
    : engineStatus === "loading"
      ? "loading"
      : engineStatus === "ready"
        ? "ready"
        : "idle";
  const phaseLabel =
    game.phase === "ended"
      ? "对局结束"
      : game.phase === "scoring"
        ? "数目阶段"
        : thinking
          ? "电脑思考中"
          : `${colorName(game.turn)}走棋`;
  const thinkingText = engineFallback
    ? "简化 AI 正在思考…"
    : engineStatus === "loading"
      ? `正在加载${engineKind === "katago" ? " KataGo" : "围棋"}引擎…${
          engineProgress && engineProgress.percent > 0
            ? ` ${Math.round(engineProgress.percent)}%`
            : ""
        }`
      : engineKind === "katago"
        ? "KataGo 正在思考…"
        : "电脑思考中…";
  const stageText = notice ?? (thinking ? thinkingText : phaseLabel);

  return (
    <div
      className="weiqi-app"
      data-current-mode={mode}
      data-current-difficulty={difficulty}
      data-current-size={size}
      data-phase={game.phase}
      data-turn={game.turn === BLACK ? "black" : "white"}
      data-moves={game.moves.length}
      data-thinking={thinking ? "true" : "false"}
      data-ai-paused={aiPaused ? "true" : "false"}
      data-engine={engineLabel}
      data-engine-kind={engineKind}
      data-katago-fallback={kataGoFallback ? "true" : "false"}
      data-ai-source={aiSource ?? ""}
      aria-busy={thinking}
    >
      <InkBackdrop />
      <div className="weiqi-shell">
        <div className="weiqi-rail">
          <header className="weiqi-topbar">
            <div className="weiqi-brand">
              <span className="weiqi-seal" aria-hidden="true">
                弈
              </span>
              <div className="weiqi-brand-text">
                <h1>松间弈</h1>
                <p>手谈 · 中国规则</p>
                <p className="weiqi-brand-state">{stageText}</p>
              </div>
            </div>
            <div className="weiqi-controls">
              <div className="weiqi-seg" role="group" aria-label="棋盘大小">
                {BOARD_SIZES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    data-size={option}
                    aria-label={`${option} 路棋盘`}
                    aria-pressed={size === option}
                    onClick={() => selectSize(option)}
                    title={`${option} 路棋盘`}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="weiqi-seg" role="group" aria-label="电脑难度">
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
              <div className="weiqi-seg" role="group" aria-label="对局模式">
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
            <div className="weiqi-tools">
              <button
                type="button"
                className={`weiqi-audio-toggle${audioSettings.music ? " is-on" : ""}`}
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
                className={`weiqi-audio-toggle${audioSettings.sfx ? " is-on" : ""}`}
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
                className="weiqi-tool-button"
                data-action="new-game"
                onClick={requestNewGame}
                title="开始新局"
              >
                新局
              </button>
              <button
                type="button"
                className="weiqi-tool-button"
                data-action="settings"
                onClick={() => setShowSettings(true)}
                title="设置与规则"
              >
                设置
              </button>
              {!isTauri ? (
                <a className="weiqi-lobby-link" href="../" title="返回棋牌大厅">
                  大厅
                </a>
              ) : null}
            </div>
          </header>

          <aside className="weiqi-side">
            <section className="weiqi-panel weiqi-status" aria-label="对局状态">
              <div className="weiqi-turn-row">
                <span
                  className={`weiqi-turn-stone weiqi-turn-stone--${
                    game.turn === BLACK ? "black" : "white"
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="weiqi-turn-label">{phaseLabel}</p>
                  <p className="weiqi-turn-sub">
                    {mode === "ai"
                      ? `你执黑，电脑执白 · ${difficultyInfo.label}`
                      : "本地双人 · 轮流落子"}
                  </p>
                </div>
              </div>
              <div className="weiqi-players">
                <div
                  className={`weiqi-player${
                    game.phase === "playing" && game.turn === BLACK ? " is-active" : ""
                  }`}
                >
                  <span className="weiqi-stone-dot weiqi-stone-dot--black" aria-hidden="true" />
                  <span className="weiqi-player-name">
                    {mode === "ai" ? "黑方 · 你" : "黑方"}
                  </span>
                  <span className="weiqi-player-captures">
                    提子 <strong data-captures="black">{game.captures.black}</strong>
                  </span>
                </div>
                <div
                  className={`weiqi-player${
                    game.phase === "playing" && game.turn === WHITE ? " is-active" : ""
                  }`}
                >
                  <span className="weiqi-stone-dot weiqi-stone-dot--white" aria-hidden="true" />
                  <span className="weiqi-player-name">
                    {mode === "ai" ? "白方 · 电脑" : "白方"}
                  </span>
                  <span className="weiqi-player-captures">
                    提子 <strong data-captures="white">{game.captures.white}</strong>
                  </span>
                </div>
              </div>
              <div className="weiqi-meta">
                <span>棋盘 {game.size} 路</span>
                <span>手数 {game.moves.length}</span>
                <span>贴目 {formatNumber(game.komi)}</span>
              </div>
              {notice ? (
                <p className="weiqi-notice" role="status">
                  {notice}
                </p>
              ) : null}
              {thinking ? (
                <div className="weiqi-thinking" role="status">
                  <div className="weiqi-thinking-head">
                    <span>{thinkingText}</span>
                    <button
                      type="button"
                      className="weiqi-link-button"
                      data-action="cancel-ai"
                      onClick={handleCancelThinking}
                    >
                      取消思考
                    </button>
                  </div>
                  {engineStatus === "loading" && !engineFallback ? (
                    <div className="weiqi-progress" aria-hidden="true">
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
                <div className="weiqi-thinking">
                  <span>已暂停电脑思考</span>
                  <button
                    type="button"
                    className="weiqi-link-button"
                    data-action="resume-ai"
                    onClick={handleResumeThinking}
                  >
                    让电脑继续
                  </button>
                </div>
              ) : null}
            </section>

            {game.phase === "scoring" ? (
              <section className="weiqi-panel weiqi-scoring" aria-label="数目">
                <h2>数目</h2>
                <p>
                  点击棋盘上的棋子组可标记死子；确认后按中国规则数子法结算。
                </p>
                {scoringEstimate ? (
                  <div className="weiqi-score-preview">
                    <span>黑 {formatNumber(scoringEstimate.blackScore)} 目</span>
                    <span>
                      白 {formatNumber(scoringEstimate.whiteScore)} 目（含贴目{" "}
                      {formatNumber(game.komi)}）
                    </span>
                  </div>
                ) : null}
                <div className="weiqi-actions">
                  <button
                    type="button"
                    className="weiqi-action weiqi-action--primary"
                    data-action="confirm-score"
                    onClick={handleConfirmScoring}
                  >
                    确认数目
                  </button>
                  <button
                    type="button"
                    className="weiqi-action"
                    data-action="resume-scoring"
                    onClick={handleResumeScoring}
                  >
                    继续对局
                  </button>
                </div>
              </section>
            ) : (
              <section className="weiqi-panel weiqi-actions-panel" aria-label="对局操作">
                <div className="weiqi-actions">
                  <button
                    type="button"
                    className="weiqi-action"
                    data-action="undo"
                    onClick={handleUndo}
                    disabled={game.phase === "ended" || game.past.length === 0}
                    title="撤回上一手"
                  >
                    悔棋
                  </button>
                  <button
                    type="button"
                    className="weiqi-action"
                    data-action="pass"
                    onClick={handlePass}
                    disabled={!humanCanPlay}
                    title="停一手"
                  >
                    停一手
                  </button>
                  <button
                    type="button"
                    className="weiqi-action weiqi-action--danger"
                    data-action="resign"
                    onClick={requestResign}
                    disabled={game.phase === "ended"}
                    title="认输"
                  >
                    认输
                  </button>
                </div>
              </section>
            )}

            {game.phase === "ended" && result ? (
              <section className="weiqi-panel weiqi-result-summary" aria-label="对局结果">
                <p className="weiqi-result-summary-title">{resultHeadline(result)}</p>
                <p className="weiqi-result-summary-sub">{lastText}</p>
              </section>
            ) : null}

            <section className="weiqi-panel weiqi-info" aria-label="对局信息">
              <p>
                <span>最后一手</span>
                <strong>{lastText}</strong>
              </p>
              <p>
                <span>电脑棋手</span>
                <strong
                  className={`weiqi-engine-badge${
                    engineFallback || kataGoFallback ? " is-fallback" : ""
                  }`}
                  title={engineFallback ?? kataGoFallback ?? undefined}
                >
                  {engineBadgeText}
                </strong>
              </p>
              <p>
                <span>难度</span>
                <strong>{difficultyEngineText}</strong>
              </p>
              {engineFallback ? (
                <p className="weiqi-fallback-hint">引擎降级：{engineFallback}</p>
              ) : null}
              {kataGoFallback ? (
                <p className="weiqi-fallback-hint">
                  KataGo 降级：{kataGoFallback}（已改用 GNU Go {difficultyInfo.level} 级）
                </p>
              ) : null}
            </section>
          </aside>
        </div>

        <main className="weiqi-stage">
          <div className="weiqi-stage-status" role="status" aria-live="polite">
            <span className="weiqi-stage-text" title={stageText}>
              {stageText}
            </span>
            <span className="weiqi-stage-tools">
              {thinking ? (
                <button
                  type="button"
                  className="weiqi-stage-button"
                  data-action="cancel-ai-stage"
                  onClick={handleCancelThinking}
                >
                  取消
                </button>
              ) : null}
              {mode === "ai" && game.phase === "playing" ? (
                <span className="weiqi-stage-engine">
                  {engineFallback
                    ? "简化 AI"
                    : engineKind === "katago"
                      ? "KataGo · 离线"
                      : "GNU Go · 离线"}
                </span>
              ) : null}
            </span>
            {thinking && engineStatus === "loading" && !engineFallback ? (
              <div className="weiqi-stage-progress" aria-hidden="true">
                <span style={{ width: `${Math.max(4, engineProgress?.percent ?? 0)}%` }} />
              </div>
            ) : null}
          </div>
          <div className="weiqi-board-wrap">
            <Board
              game={game}
              canPlay={humanCanPlay}
              territory={territory}
              captureFx={captureFx}
              onPlay={handlePlay}
              onToggleDead={handleToggleDead}
            />
          </div>
        </main>
      </div>

      {showSettings ? (
        <div className="weiqi-modal-backdrop" role="presentation">
          <div
            className="weiqi-modal weiqi-settings"
            role="dialog"
            aria-modal="true"
            aria-label="设置与规则"
          >
            <div className="weiqi-modal-head">
              <h2>设置与规则</h2>
              <button
                type="button"
                className="weiqi-modal-close"
                data-action="close-settings"
                onClick={() => setShowSettings(false)}
                aria-label="关闭设置"
              >
                ×
              </button>
            </div>
            <section>
              <h3>声音</h3>
              <div className="weiqi-modal-audio">
                <button
                  type="button"
                  className={`weiqi-setting-toggle${audioSettings.music ? " is-on" : ""}`}
                  aria-pressed={audioSettings.music}
                  onClick={() => toggleAudio("music")}
                >
                  背景音乐：{audioSettings.music ? "开" : "关"}
                </button>
                <button
                  type="button"
                  className={`weiqi-setting-toggle${audioSettings.sfx ? " is-on" : ""}`}
                  aria-pressed={audioSettings.sfx}
                  onClick={() => toggleAudio("sfx")}
                >
                  落子音效：{audioSettings.sfx ? "开" : "关"}
                </button>
              </div>
            </section>
            <section>
              <h3>中国规则</h3>
              <ul>
                <li>数子法：活子与只被该方活子围住的空点都计入该方；白方贴目 7.5 目。</li>
                <li>禁止自杀；禁止全局同形（位置超级劫）。</li>
                <li>双方连续停一手后进入数目阶段，可点击棋组标记死子，再确认数目。</li>
                <li>默认 19 路，也可选 13 路、9 路快速棋。</li>
              </ul>
            </section>
            <section>
              <h3>电脑棋手</h3>
              <p>
                入门/普通使用 GNU Go 3.8.1 单线程 WASM（按需加载约 3.6MB，
                GPL-3.0-or-later）；高手使用 KataGo b10c128 int8 与 ONNX Runtime
                Web（首次按需加载约 18MB，MIT）。引擎给出的着法仍由本项目的规则层
                再次校验；KataGo 失败自动降级 GNU Go 10 级，再失败降级本地简化 AI。
              </p>
            </section>
            <section>
              <h3>操作</h3>
              <ul>
                <li>点击最近交叉点落子；19 路在手机上会自动取最近点，支持 9/13 路快速棋。</li>
                <li>人机模式下悔棋会同时撤回电脑上一手；电脑思考时可取消。</li>
                <li>背景音乐《松间弈》首次点击或按键后开始循环播放。</li>
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {confirmRequest ? (
        <div className="weiqi-modal-backdrop" role="presentation">
          <div
            className="weiqi-modal weiqi-confirm"
            role="dialog"
            aria-modal="true"
            aria-label={confirmRequest.title}
          >
            <h2>{confirmRequest.title}</h2>
            <p>{confirmRequest.message}</p>
            <div className="weiqi-modal-actions">
              <button
                type="button"
                className="weiqi-action"
                data-confirm="no"
                onClick={() => setConfirmRequest(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="weiqi-action weiqi-action--primary"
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
        <div className="weiqi-modal-backdrop" role="presentation">
          <div
            className="weiqi-modal weiqi-result"
            role="dialog"
            aria-modal="true"
            aria-label="对局结果"
          >
            <div
              className={`weiqi-result-seal${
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
            <p className="weiqi-result-headline">{resultHeadline(result)}</p>
            {result.method === "area" ? (
              <>
                <p className="weiqi-result-method">
                  中国规则 · 数子法 · 贴目 {formatNumber(result.komi)} 目
                </p>
                <dl className="weiqi-result-scores">
                  <div>
                    <dt>黑方</dt>
                    <dd>{formatNumber(result.blackScore)} 目</dd>
                    <span>
                      子 {result.blackArea - result.blackTerritory} + 地{" "}
                      {result.blackTerritory}
                    </span>
                  </div>
                  <div>
                    <dt>白方</dt>
                    <dd>{formatNumber(result.whiteScore)} 目</dd>
                    <span>
                      子 {result.whiteArea - result.whiteTerritory} + 地{" "}
                      {result.whiteTerritory} + 贴目 {formatNumber(result.komi)}
                    </span>
                  </div>
                </dl>
              </>
            ) : (
              <p className="weiqi-result-method">中盘认输，不数子。</p>
            )}
            <div className="weiqi-modal-actions">
              <button
                type="button"
                className="weiqi-action"
                data-action="view-board"
                onClick={() => setResultDismissed(true)}
              >
                查看棋盘
              </button>
              <button
                type="button"
                className="weiqi-action weiqi-action--primary"
                data-action="rematch"
                onClick={() => startNewGame(size, mode, difficulty)}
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
