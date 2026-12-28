import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Board } from "./ui/Board";
import { AiClient, isAbortError } from "./ai/aiClient";
import { FairyClient } from "./ai/fairyClient";
import {
  DIFFICULTY_OPTIONS,
  findBestMove,
  optionsForDifficulty,
  type Difficulty,
  type SearchResult,
} from "./ai/search";
import {
  createGame,
  describeStatus,
  makeGameMove,
  type GameState,
} from "./core/game";
import { findKing } from "./core/moves";
import { moveToChineseNotation } from "./core/notation";
import {
  type Move,
  type Side,
} from "./core/types";

type Mode = "ai" | "local";

const HUMAN_SIDE: Side = "red";
const AI_SIDE: Side = "black";
const TURN_ARIA_LABEL: Record<Side, string> = { red: "红方", black: "黑方" };

interface HintRequest {
  game: GameState;
  difficulty: Difficulty;
}

function isTauriRuntime(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "__TAURI_INTERNALS__" in window ||
    "__TAURI__" in window ||
    window.location.protocol === "tauri:" ||
    window.location.hostname === "tauri.localhost"
  );
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createGame());
  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>("hard");
  const [selected, setSelected] = useState<number | null>(null);
  const [hint, setHint] = useState<Move | null>(null);
  const [hintRequest, setHintRequest] = useState<HintRequest | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastAiSource, setLastAiSource] = useState<
    "fairy-stockfish" | "local" | "fallback" | null
  >(null);

  const moveClientRef = useRef<AiClient | null>(null);
  const hintClientRef = useRef<AiClient | null>(null);
  const fairyClientRef = useRef<FairyClient | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;
  const moveListRef = useRef<HTMLDivElement | null>(null);

  const isTauri = useMemo(() => isTauriRuntime(), []);
  const moveClient = useCallback((): AiClient => {
    if (!moveClientRef.current) moveClientRef.current = new AiClient();
    return moveClientRef.current;
  }, []);
  const hintClient = useCallback((): AiClient => {
    if (!hintClientRef.current) hintClientRef.current = new AiClient();
    return hintClientRef.current;
  }, []);
  const fairyClient = useCallback((): FairyClient => {
    if (!fairyClientRef.current) fairyClientRef.current = new FairyClient();
    return fairyClientRef.current;
  }, []);

  // 每次棋局变化都清理选择、提示和上一次搜索的残留状态。
  useEffect(() => {
    setSelected(null);
    setHint(null);
    setHintRequest(null);
    setHintLoading(false);
    setNotice(null);
    setError(null);
  }, [game]);

  // 电脑走棋：放在 Web Worker 中搜索；重开/悔棋/切换难度时取消。
  useEffect(() => {
    if (mode !== "ai" || game.status.type !== "playing" || game.turn !== AI_SIDE) {
      setThinking(false);
      return;
    }
    let cancelled = false;
    setThinking(true);
    // 简单/普通使用项目内的快速搜索引擎；困难使用单线程 Fairy-Stockfish。
    const client = difficulty === "hard" ? fairyClient() : moveClient();
    client
      .search(game.board, game.turn, difficulty)
      .then((result: SearchResult) => {
        if (cancelled) return;
        const aiMove = result.move;
        if (aiMove === null) {
          setThinking(false);
          return;
        }
        if (!game.legalMoves.includes(aiMove)) {
          setError("电脑返回了非法走法，请重新开局。");
          setThinking(false);
          return;
        }
        setLastAiSource(difficulty === "hard" ? "fairy-stockfish" : "local");
        setGame((previous) => (previous === game ? makeGameMove(previous, aiMove) : previous));
        setThinking(false);
      })
      .catch((searchError: unknown) => {
        if (cancelled || isAbortError(searchError)) return;
        // Worker 异常时退回主线程浅层搜索，再不行就随机走一步，保证棋局能继续。
        let fallbackMove: Move | null = null;
        try {
          fallbackMove = findBestMove(
            game.board,
            game.turn,
            optionsForDifficulty(difficulty === "hard" ? "normal" : "easy"),
          ).move;
        } catch {
          fallbackMove = null;
        }
        if (fallbackMove === null && game.legalMoves.length > 0) {
          fallbackMove = game.legalMoves[Math.floor(Math.random() * game.legalMoves.length)];
        }
        if (fallbackMove !== null && game.legalMoves.includes(fallbackMove)) {
          setLastAiSource("fallback");
          setGame((previous) =>
            previous === game ? makeGameMove(previous, fallbackMove as Move) : previous,
          );
        } else {
          setError("电脑走子失败，请点击“新局”重试。");
        }
        setThinking(false);
      });
    return () => {
      cancelled = true;
      client.cancel();
    };
  }, [difficulty, fairyClient, game, mode, moveClient]);

  // 走子提示：简单/普通时与电脑走棋分开 Worker，避免互相排队；
  // 困难时和电脑走棋共用同一个 Fairy-Stockfish Worker。
  useEffect(() => {
    if (!hintRequest) return;
    const { game: targetGame, difficulty: targetDifficulty } = hintRequest;
    let cancelled = false;
    const usingFairy = targetDifficulty === "hard";
    const client = usingFairy ? fairyClient() : hintClient();
    client
      .search(targetGame.board, targetGame.turn, targetDifficulty)
      .then((result) => {
        if (cancelled || result.move === null) return;
        if (gameRef.current !== targetGame) return;
        setHint(result.move);
        setNotice(`提示：${moveToChineseNotation(targetGame.board, result.move)}`);
      })
      .catch((searchError: unknown) => {
        if (!cancelled && !isAbortError(searchError)) {
          setError("提示计算失败，请稍后重试。");
        }
      })
      .finally(() => {
        if (!cancelled) setHintLoading(false);
      });
    return () => {
      cancelled = true;
      // 困难模式下“提示”和“电脑走棋”共用引擎。这里不能无条件 cancel()，
      // 否则清除旧提示时可能误取消刚刚开始的新一步电脑搜索；新搜索会顶掉旧提示，
      // 否则让旧提示在 1.5 秒内自然结束，结果会被 cancelled 忽略。
      if (!usingFairy) client.cancel();
      setHintLoading(false);
    };
  }, [fairyClient, hintClient, hintRequest]);

  useEffect(() => {
    const element = moveListRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [game.moves.length]);

  useEffect(
    () => () => {
      moveClientRef.current?.cancel();
      hintClientRef.current?.cancel();
      fairyClientRef.current?.cancel();
    },
    [],
  );

  const gameOver = game.status.type !== "playing";
  const humanTurn = mode === "local" || game.turn === HUMAN_SIDE;
  const canInteract = !gameOver && humanTurn;
  const checkSquare = game.check ? findKing(game.board, game.turn) : null;
  const lastMove =
    game.moves.length > 0 ? game.moves[game.moves.length - 1] : null;

  const canUndo = useMemo(() => {
    if (mode === "local") return game.parent !== null;
    let target: GameState | null = game.parent;
    while (target && target.turn !== HUMAN_SIDE) target = target.parent;
    return target !== null;
  }, [game, mode]);

  const handleMove = useCallback(
    (move: Move) => {
      setGame((previous) => {
        if (previous.status.type !== "playing") return previous;
        if (mode === "ai" && previous.turn !== HUMAN_SIDE) return previous;
        if (!previous.legalMoves.includes(move)) return previous;
        return makeGameMove(previous, move);
      });
    },
    [mode],
  );

  const startNewGame = () => {
    moveClient().cancel();
    hintClient().cancel();
    fairyClient().cancel();
    setGame(createGame());
  };

  const undo = () => {
    if (mode === "local") {
      if (game.parent) setGame(game.parent);
      return;
    }
    let target: GameState | null = game.parent;
    while (target && target.turn !== HUMAN_SIDE) target = target.parent;
    if (target) setGame(target);
  };

  const changeMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setSelected(null);
    setHint(null);
    setHintRequest(null);
    setHintLoading(false);
    setNotice(null);
    setError(null);
  };

  const changeDifficulty = (next: Difficulty) => {
    if (next === difficulty) return;
    setDifficulty(next);
    setSelected(null);
    setHint(null);
    setHintRequest(null);
    setHintLoading(false);
    setNotice(null);
    setError(null);
  };

  const requestHint = () => {
    if (gameOver || !humanTurn || hintLoading) return;
    setHint(null);
    setNotice(null);
    setError(null);
    setHintLoading(true);
    // 双人模式没有“电脑难度”，提示使用轻量的内置搜索，不要把强引擎带进来。
    setHintRequest({ game, difficulty: mode === "local" ? "normal" : difficulty });
  };

  const statusText = useMemo(() => {
    if (game.status.type !== "playing") {
      const description = describeStatus(game.status);
      if (mode === "ai" && game.status.type === "win") {
        return `${description} · ${game.status.winner === HUMAN_SIDE ? "你赢了" : "电脑获胜"}`;
      }
      return description;
    }
    if (mode === "ai" && game.turn === AI_SIDE) {
      return `电脑${thinking ? "思考中" : "走子"}…${game.check ? " · 将军！" : ""}`;
    }
    const sideName = TURN_ARIA_LABEL[game.turn];
    return `${sideName}走棋${mode === "ai" ? "（你）" : ""}${game.check ? " · 将军！" : ""}`;
  }, [game, mode, thinking]);

  const dotSide: Side = game.status.type === "win" ? game.status.winner : game.turn;
  const statusClassName = [
    "xq-status",
    gameOver ? "xq-status--result" : "",
    !gameOver && game.check ? "xq-status--check" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const statusBar = (
    <div className={statusClassName} role="status" aria-live="polite">
      <span
        className={`xq-turn-dot xq-turn-dot--${dotSide}`}
        aria-label={`${TURN_ARIA_LABEL[dotSide]}${gameOver ? "结果" : "行棋"}`}
      />
      <span className="xq-status-text">{statusText}</span>
    </div>
  );

  const moveRows: ReactNode[] = [];
  for (let index = 0; index < game.notations.length; index += 2) {
    const lastIndex = game.moves.length - 1;
    moveRows.push(
      <div className="xq-move-row" key={`move-row-${index}`}>
        <span className="xq-move-index">{index / 2 + 1}.</span>
        <span
          className={`xq-move ${index === lastIndex ? "is-last" : ""}`}
        >
          {game.notations[index]}
        </span>
        <span
          className={`xq-move ${index + 1 === lastIndex ? "is-last" : ""}`}
        >
          {game.notations[index + 1] ?? ""}
        </span>
      </div>,
    );
  }

  return (
    <div className="xq-app" data-ai-source={lastAiSource ?? undefined}>
      <header className="xq-header">
        <div className="xq-brand">
          <span className="xq-seal" aria-hidden="true">
            帅
          </span>
          <div className="xq-brand-text">
            <h1>中国象棋</h1>
            <p>单机版 · 楚河汉界</p>
          </div>
        </div>
        {!isTauri && (
          <a className="xq-lobby-link" href="../" aria-label="返回棋牌大厅">
            ← 大厅
          </a>
        )}
      </header>

      <main className="xq-main">
        <section className="xq-board-column" aria-label="棋盘">
          <div className="xq-status-slot xq-status-slot--board">{statusBar}</div>
          <div className="xq-board-wrap">
            <Board
              board={game.board}
              turn={game.turn}
              selected={selected}
              legalMoves={game.legalMoves}
              lastMove={lastMove}
              hint={hint}
              checkSquare={checkSquare}
              canInteract={canInteract}
              onSelect={setSelected}
              onMove={handleMove}
            />
          </div>
        </section>

        <aside className="xq-side" aria-label="对局操作">
          <div className="xq-status-slot xq-status-slot--panel">{statusBar}</div>

          <div className="xq-panel">
            <div className="xq-panel-row xq-panel-row--segments">
              <div className="xq-seg" role="group" aria-label="对局模式">
                <button
                  type="button"
                  data-mode="ai"
                  className={mode === "ai" ? "is-active" : ""}
                  aria-pressed={mode === "ai"}
                  title="人机对战"
                  onClick={() => changeMode("ai")}
                >
                  人机
                </button>
                <button
                  type="button"
                  data-mode="local"
                  className={mode === "local" ? "is-active" : ""}
                  aria-pressed={mode === "local"}
                  title="双人本地对弈"
                  onClick={() => changeMode("local")}
                >
                  双人
                </button>
              </div>
              {mode === "ai" && (
                <div className="xq-seg" role="group" aria-label="电脑难度">
                  {DIFFICULTY_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      data-difficulty={option.id}
                      className={difficulty === option.id ? "is-active" : ""}
                      aria-pressed={difficulty === option.id}
                      title={
                        option.id === "hard"
                          ? "电脑难度：困难（Fairy-Stockfish 引擎）"
                          : `电脑难度：${option.label}`
                      }
                      onClick={() => changeDifficulty(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="xq-actions">
              <button
                type="button"
                className="xq-action xq-action--primary"
                title="重新开始一局"
                onClick={startNewGame}
              >
                新局
              </button>
              <button
                type="button"
                className="xq-action"
                title="撤销上一步"
                disabled={!canUndo}
                onClick={undo}
              >
                悔棋
              </button>
              <button
                type="button"
                className="xq-action"
                title="显示一步推荐走法"
                disabled={!canInteract || hintLoading}
                onClick={requestHint}
              >
                {hintLoading ? "提示中" : "提示"}
              </button>
            </div>

            {error && (
              <p className="xq-message xq-message--error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="xq-message xq-message--notice" role="status">
                {notice}
              </p>
            )}

            <section className="xq-moves" aria-label="棋谱">
              <div className="xq-moves-title">棋谱</div>
              <div className="xq-move-list" ref={moveListRef}>
                {moveRows.length > 0 ? (
                  moveRows
                ) : (
                  <p className="xq-move-empty">尚未落子</p>
                )}
              </div>
            </section>

            <p className="xq-help">
              点击棋子选择，再点落点走棋；也可以直接拖动棋子。当前轮到
              {TURN_ARIA_LABEL[game.turn]}。
              {mode === "ai" && difficulty === "hard" && (
                <span
                  className={`xq-engine-badge${lastAiSource === "fallback" ? " is-fallback" : ""}`}
                >
                  {lastAiSource === "fallback"
                    ? "困难引擎已降级为内置搜索"
                    : "困难引擎：Fairy-Stockfish"}
                </span>
              )}
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
