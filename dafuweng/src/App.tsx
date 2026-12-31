import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { pickOpponents, type CharacterId } from "./characters";
import { DIFFICULTY_OPTIONS, loadDifficulty, saveDifficulty } from "./settings";
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from "./audio/settings";
import { dafuwengAudio } from "./audio/audio";
import {
} from "./core/board";
import {
  buyProperty,
  canRoll,
  createGame,
  dismissCard,
  endTurn,
  randomSeed,
  rollDice,
  skipPurchase,
  upgradeProperty,
} from "./core/game";
import { aiStep } from "./ai/ai";
import type { Direction, GameState, Seat } from "./core/types";
import {
  clearSavedGame,
  loadSavedGame,
  saveGame,
} from "./persistence";
import { isTauriRuntime } from "./runtime";
import { ActionBar } from "./ui/ActionBar";
import { CharacterSelect } from "./ui/CharacterSelect";
import { CityPanel } from "./ui/CityPanel";
import { IsoBoard, type TokenVisual } from "./ui/IsoBoard";
import { PlayerRail } from "./ui/PlayerRail";
import {
  CardDialog,
  CityInfoModal,
  ConfirmNewModal,
  LogModal,
  ResumeModal,
  ResultModal,
  SettingsModal,
} from "./ui/Modals";
import {
  directionForPosition,
  directionForStep,
  initialDirections,
  preloadActiveSprites,
} from "./ui/sprites";
import { seatColor } from "./ui/theme";

const AI_ROLL_DELAY_MS = 650;
const AI_ACTION_DELAY_MS = 470;
const AI_CARD_DELAY_MS = 1700;
// 每走一格 500ms，即每秒 2 格。
const STEP_DELAY_MS = 500;
const MOVE_START_DELAY_MS = 280;
const EMPTY_DIRECTIONS: Record<Seat, Direction> = {
  0: "down",
  1: "down",
  2: "down",
  3: "down",
};

type Screen = "select" | "game";

function delayClass(phase: GameState["phase"]): number {
  if (phase === "await-roll") return AI_ROLL_DELAY_MS;
  if (phase === "await-card") return AI_CARD_DELAY_MS;
  return AI_ACTION_DELAY_MS;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("select");
  const [selected, setSelected] = useState<CharacterId>("songjiang");
  const [opponentSeed, setOpponentSeed] = useState(() => randomSeed());
  const [opponents, setOpponents] = useState<CharacterId[]>(() =>
    pickOpponents("songjiang", opponentSeed),
  );
  const [difficulty, setDifficulty] = useState(() => loadDifficulty());
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [savedGame, setSavedGame] = useState<GameState | null>(() => loadSavedGame());
  const [resumeOpen, setResumeOpen] = useState(() => loadSavedGame() !== null);
  const [game, setGame] = useState<GameState | null>(null);
  const [inspectTile, setInspectTile] = useState<number | null>(null);
  const [cityModalTile, setCityModalTile] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [visual, setVisual] = useState<TokenVisual | null>(null);
  const [motionBusy, setMotionBusy] = useState(false);
  const [diceRolling, setDiceRolling] = useState(false);
  const [directions, setDirections] = useState<Record<Seat, Direction>>(EMPTY_DIRECTIONS);
  const directionsRef = useRef<Record<Seat, Direction>>(EMPTY_DIRECTIONS);
  const seenRollId = useRef(0);
  const seenLogId = useRef(0);
  const cancelMotionRef = useRef<(() => void) | null>(null);
  const lastRollId = game?.lastRoll?.id;

  useEffect(() => {
    dafuwengAudio.setSettings(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  useEffect(() => {
    if (!game) return;
    if (game.result || game.phase === "ended") {
      clearSavedGame();
      setSavedGame(null);
      return;
    }
    saveGame(game);
  }, [game]);

  useEffect(() => {
    if (!game) return;
    const lastLog = game.log[game.log.length - 1];
    const lastId = lastLog?.id ?? 0;
    if (seenLogId.current === 0) {
      seenLogId.current = lastId;
      return;
    }
    const fresh = game.log.filter((entry) => entry.id > seenLogId.current);
    seenLogId.current = lastId;
    const timers = fresh
      .filter((entry) => entry.sound)
      .map((entry, index) =>
        window.setTimeout(
          () => {
            if (entry.sound) dafuwengAudio.play(entry.sound);
          },
          index * 190,
        ),
      );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [game]);

  useLayoutEffect(() => {
    if (!game || !lastRollId) return;
    if (seenRollId.current === lastRollId) return;
    seenRollId.current = lastRollId;
    const roll = game.lastRoll;
    if (!roll) return;
    cancelMotionRef.current?.();
    setInspectTile(null);
    setDiceRolling(true);
    setMotionBusy(true);
    const seat = roll.seat;
    const startDirection = directionsRef.current[seat] ?? directionForPosition(roll.from);
    setVisual({
      seat,
      position: roll.from,
      direction: startDirection,
      walking: false,
    });
    let step = 0;
    let cancelled = false;
    let timer = 0;
    const advance = (): void => {
      if (cancelled) return;
      if (step >= roll.path.length) {
        setVisual(null);
        setMotionBusy(false);
        setDiceRolling(false);
        cancelMotionRef.current = null;
        return;
      }
      const target = roll.path[step];
      const from = step === 0 ? roll.from : roll.path[step - 1];
      const direction = directionForStep(from, target);
      setVisual({
        seat,
        position: target,
        from,
        direction,
        walking: true,
        startedAt: performance.now(),
        durationMs: STEP_DELAY_MS,
      });
      setDirections((previous) => {
        const next = { ...previous, [seat]: direction };
        directionsRef.current = next;
        return next;
      });
      step += 1;
      timer = window.setTimeout(advance, STEP_DELAY_MS);
    };
    timer = window.setTimeout(advance, MOVE_START_DELAY_MS);
    cancelMotionRef.current = () => {
      cancelled = true;
      window.clearTimeout(timer);
      setVisual(null);
      setMotionBusy(false);
      setDiceRolling(false);
      cancelMotionRef.current = null;
    };
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [game, lastRollId]);

  useEffect(() => {
    if (!game || screen !== "game" || game.result || motionBusy) return;
    if (settingsOpen || confirmNew || logOpen || cityModalTile !== null || resultOpen) return;
    const current = game.players[game.current];
    if (current.isHuman) return;
    const timer = window.setTimeout(() => {
      setGame((previous) => (previous ? aiStep(previous) : previous));
    }, delayClass(game.phase));
    return () => window.clearTimeout(timer);
  }, [game, screen, motionBusy, settingsOpen, confirmNew, logOpen, cityModalTile, resultOpen]);

  useEffect(() => {
    if (!game?.result) {
      setResultOpen(false);
      return;
    }
    if (motionBusy) return;
    const timer = window.setTimeout(() => setResultOpen(true), 600);
    return () => window.clearTimeout(timer);
  }, [game?.result, motionBusy]);

  const beginGame = (state: GameState): void => {
    cancelMotionRef.current?.();
    seenLogId.current = state.log[state.log.length - 1]?.id ?? 0;
    seenRollId.current = state.lastRoll?.id ?? 0;
    const initial = initialDirections(state);
    directionsRef.current = initial;
    setDirections(initial);
    setGame(state);
    setScreen("game");
    setInspectTile(null);
    setCityModalTile(null);
    setSettingsOpen(false);
    setConfirmNew(false);
    setLogOpen(false);
    setResultOpen(false);
    setSavedGame(null);
    preloadActiveSprites(state);
  };

  const handleStart = (): void => {
    const state = createGame({
      seed: randomSeed(),
      difficulty,
      humanSeat: 0,
      characters: [selected, ...opponents],
    });
    beginGame(state);
    dafuwengAudio.playIntro(selected);
  };

  const handleResume = (): void => {
    if (!savedGame) return;
    const state = savedGame;
    setResumeOpen(false);
    beginGame(state);
  };

  const handleDiscardSaved = (): void => {
    clearSavedGame();
    setSavedGame(null);
    setResumeOpen(false);
  };

  const handleReselect = (id: CharacterId): void => {
    setSelected(id);
    setOpponents(pickOpponents(id, opponentSeed));
  };

  const handleReroll = (): void => {
    const seed = randomSeed();
    setOpponentSeed(seed);
    setOpponents(pickOpponents(selected, seed));
  };

  const handleDifficulty = (next: typeof difficulty): void => {
    setDifficulty(next);
    saveDifficulty(next);
    if (game && !game.result) setGame({ ...game, difficulty: next });
  };

  const handlePlayIntro = (id: CharacterId): void => {
    dafuwengAudio.playIntro(id);
  };

  const handleRoll = (): void => {
    if (!game || motionBusy || !canRoll(game) || !game.players[game.current].isHuman) return;
    setGame(rollDice(game));
  };

  const handleBuy = (): void => {
    if (!game || motionBusy) return;
    setGame(buyProperty(game));
  };

  const handleSkipBuy = (): void => {
    if (!game || motionBusy) return;
    setGame(skipPurchase(game));
  };

  const handleUpgrade = (): void => {
    if (!game || motionBusy) return;
    setGame(upgradeProperty(game));
  };

  const handleEndTurn = (): void => {
    if (!game || motionBusy) return;
    setGame(endTurn(game));
  };

  const handleDismissCard = (): void => {
    if (!game || motionBusy) return;
    setGame(dismissCard(game));
  };

  const handleOpenCity = (tileIndex: number): void => {
    setCityModalTile(tileIndex);
  };

  const handleRequestNew = (): void => {
    if (game?.result) {
      handleBackToSelect();
      return;
    }
    setConfirmNew(true);
  };

  const handleBackToSelect = (): void => {
    cancelMotionRef.current?.();
    clearSavedGame();
    setGame(null);
    setScreen("select");
    setInspectTile(null);
    setCityModalTile(null);
    setResultOpen(false);
    setLogOpen(false);
    setSettingsOpen(false);
    setConfirmNew(false);
    setSavedGame(null);
    const seed = randomSeed();
    setOpponentSeed(seed);
    setOpponents(pickOpponents(selected, seed));
  };

  const toggleAudio = (key: keyof AudioSettings): void => {
    setAudioSettings((previous) => ({ ...previous, [key]: !previous[key] }));
  };

  const detailTile = game
    ? inspectTile ?? game.players[game.current].position
    : null;
  const humanTurn =
    Boolean(game) &&
    !game?.result &&
    game?.players[game.current]?.isHuman === true;
  const humanCard =
    game &&
    humanTurn &&
    game.phase === "await-card" &&
    game.pendingCard &&
    !motionBusy &&
    !resultOpen
      ? game.pendingCard
      : null;
  const currentDifficulty =
    DIFFICULTY_OPTIONS.find((option) => option.value === difficulty)?.label ?? "普通";

  return (
    <>
      {screen === "select" ? (
        <CharacterSelect
          selected={selected}
          opponents={opponents}
          difficulty={difficulty}
          savedGame={savedGame}
          onSelect={handleReselect}
          onReroll={handleReroll}
          onDifficultyChange={handleDifficulty}
          onStart={handleStart}
          onOpenSettings={() => setSettingsOpen(true)}
          onPlayIntro={handlePlayIntro}
          onResumeSaved={() => setResumeOpen(true)}
        />
      ) : game ? (
        <div className="dw-app" data-testid="game-screen">
          <header className="dw-topbar">
            <div className="dw-topbar__left">
              {!isTauriRuntime() && (
                <a className="dw-backlink" href="../" aria-label="返回棋牌大厅">
                  ← <span className="dw-hide-sm">棋牌大厅</span>
                </a>
              )}
              <span className="dw-topbar__brand">
                <span className="dw-topbar__seal">富</span>
                <span>
                  大富翁
                  <small>富甲天下</small>
                </span>
              </span>
            </div>
            <div className="dw-topbar__meta">
              <span className="dw-chip">第 {game.round} 轮</span>
              <span className="dw-chip dw-chip--difficulty">{currentDifficulty}</span>
              <span
                className="dw-chip dw-chip--turn"
                style={{ ["--seat-color" as string]: seatColor(game.current) }}
              >
                {game.players[game.current].isHuman
                  ? "你的回合"
                  : `${game.players[game.current].name}行棋`}
              </span>
            </div>
            <div className="dw-topbar__buttons">
              <button
                type="button"
                className="dw-btn dw-btn--small dw-btn--top"
                onClick={() => setLogOpen(true)}
                aria-label="对局记录"
                data-action="open-log"
              >
                <span className="dw-btn__short">录</span>
                <span className="dw-btn__long">对局记录</span>
              </button>
              <button
                type="button"
                className="dw-btn dw-btn--small dw-btn--top"
                onClick={() => setSettingsOpen(true)}
                aria-label="设置与规则"
                data-action="open-settings"
              >
                <span className="dw-btn__short">设</span>
                <span className="dw-btn__long">设置</span>
              </button>
              <button
                type="button"
                className="dw-btn dw-btn--small dw-btn--top"
                onClick={handleRequestNew}
                aria-label="新开一局"
                data-action="new-game"
              >
                <span className="dw-btn__short">新</span>
                <span className="dw-btn__long">新开一局</span>
              </button>
            </div>
          </header>

          <div className="dw-game" data-motion-busy={motionBusy ? "true" : "false"}>
            <aside className="dw-area-players">
              <PlayerRail state={game} />
              <div className="dw-logside">
                <div className="dw-logside__head">
                  <span className="dw-eyebrow">棋局脉络</span>
                  <button type="button" className="dw-linkbtn" onClick={() => setLogOpen(true)}>
                    全部
                  </button>
                </div>
                <ol>
                  {game.log.slice(-6).reverse().map((entry) => (
                    <li key={entry.id} className={`dw-log--${entry.tone ?? "normal"}`}>
                      {entry.text}
                    </li>
                  ))}
                </ol>
              </div>
            </aside>

            <section className="dw-area-board" aria-label="棋盘">
              <IsoBoard
                state={game}
                inspectTile={detailTile}
                onInspect={setInspectTile}
                visual={visual}
                directions={directions}
                diceRolling={diceRolling}
              />
            </section>

            <aside className="dw-area-city">
              {detailTile !== null && (
                <CityPanel
                  state={game}
                  tileIndex={detailTile}
                  onOpenCity={handleOpenCity}
                />
              )}
            </aside>

            <div className="dw-area-actions">
              <ActionBar
                state={game}
                busy={motionBusy}
                onRoll={handleRoll}
                onBuy={handleBuy}
                onSkipBuy={handleSkipBuy}
                onUpgrade={handleUpgrade}
                onEndTurn={handleEndTurn}
                onDismissCard={handleDismissCard}
              />
            </div>
          </div>
        </div>
      ) : null}

      {game && game.result && resultOpen && (
        <ResultModal
          state={game}
          onAgain={handleBackToSelect}
          onClose={() => setResultOpen(false)}
        />
      )}
      {humanCard && <CardDialog card={humanCard} onDismiss={handleDismissCard} />}
      {resumeOpen && savedGame && (
        <ResumeModal
          state={savedGame}
          onResume={handleResume}
          onNewGame={handleDiscardSaved}
        />
      )}
      {settingsOpen && (
        <SettingsModal
          difficulty={difficulty}
          audioSettings={audioSettings}
          onDifficultyChange={handleDifficulty}
          onToggleBgm={() => toggleAudio("bgm")}
          onToggleSfx={() => toggleAudio("sfx")}
          onToggleVoice={() => toggleAudio("voice")}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {confirmNew && (
        <ConfirmNewModal
          onCancel={() => setConfirmNew(false)}
          onConfirm={handleBackToSelect}
        />
      )}
      {game && cityModalTile !== null && (
        <CityInfoModal
          state={game}
          tileIndex={cityModalTile}
          onClose={() => setCityModalTile(null)}
        />
      )}
      {game && logOpen && (
        <LogModal state={game} onClose={() => setLogOpen(false)} />
      )}
    </>
  );
}
