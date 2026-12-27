import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import { audio } from "./audio/audio";
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from "./audio/settings";
import {
  appReducer,
  createInitialAppState,
  introIdsForPlayers,
  voiceIdForPlayer,
} from "./appState";
import { chooseBotAction } from "./bot/bot";
import {
  type Action,
  type BidScore,
  type GameState,
  applyAction,
  getObservation,
} from "./core/engine";
import { type PlayOption, generatePlays } from "./core/generate";
import { beats, isBombLike, parsePattern, patternLabel } from "./core/pattern";
import {
  SPECIAL_EFFECT_DURATION,
  specialEffectForPattern,
  type PlayEffect,
} from "./effects";
import {
  loadSavedGame,
  saveGameState,
} from "./persistence";
import {
  ASSET_TOTAL,
  preloadGameAssets,
  type AssetLoadProgress,
} from "./preloadAssets";
import { BrandMark } from "./ui/BrandMark";
import { CardBack, PlayingCard } from "./ui/CardView";
import { DealAnimation } from "./ui/DealAnimation";
import { LoadingScreen } from "./ui/LoadingScreen";
import { PlayerAvatar } from "./ui/PlayerAvatar";
import { PlayerPanel } from "./ui/PlayerPanel";
import { PlayAnimation, type PlayFlight, type PlaySource } from "./ui/PlayAnimation";
import { RestorePrompt } from "./ui/RestorePrompt";
import { ResultOverlay } from "./ui/ResultOverlay";
import { SpecialEffect } from "./ui/SpecialEffect";
import { WinFireworksEffect } from "./ui/WinFireworksEffect";
import {
  candidatesForAnchor,
  isPlainSimpleCandidate,
  type AnchorPreference,
  type AutoPlayCandidate,
} from "./ui/autoPlay";
import "./styles.css";

const HUMAN = 0;
const BOT_DELAY_MS = 780;
const BOT_PLAY_DELAY_MS = 1000;
const AUTO_PASS_DELAY_MS = 1000;
const DEAL_ANIMATION_MS = 2100;
const VICTORY_EFFECT_MS = 2800;
// 竖屏高屏：手牌超过 10 张时分成两行，增加每张牌的露出宽度。
const TWO_ROW_HAND_QUERY = "(max-width: 760px) and (orientation: portrait) and (min-height: 700px)";
const HOVER_DELAY_MS = 120;

interface CandidateSession {
  anchor: number;
  candidates: AutoPlayCandidate[];
  index: number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function roleFor(game: GameState, player: number): "landlord" | "farmer" | null {
  if (game.landlord === null) return null;
  return game.landlord === player ? "landlord" : "farmer";
}

function prefersTouchControls(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: none), (pointer: coarse)").matches
  );
}

function playedCardsClassName(count: number): string {
  if (count > 10) return "played-cards played-cards--many";
  if (count > 7) return "played-cards played-cards--medium";
  return "played-cards";
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [query]);
  return matches;
}

function fallbackPlaySource(): PlaySource {
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    width: 87,
    height: 123,
  };
}

function playSourceOf(element: Element | null, fallback: PlaySource): PlaySource {
  if (!element) return fallback;
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: rect.width,
    height: rect.height,
  };
}

function humanPlaySources(cards: readonly number[]): PlaySource[] {
  const fallback = fallbackPlaySource();
  return cards.map((card) =>
    playSourceOf(document.querySelector(`.hand [data-card="${card}"]`), fallback),
  );
}

function botPlaySources(player: number, count: number): PlaySource[] {
  const side = player === 1 ? "right" : "left";
  const stack = document.querySelector(`.opponent--${side} .card-back-stack`);
  const base = playSourceOf(stack, fallbackPlaySource());
  const card = playSourceOf(stack?.querySelector(".card") ?? null, {
    ...base,
    width: 54,
    height: 75,
  });
  const step = count > 1 ? Math.min(9, 120 / (count - 1)) : 0;
  return Array.from({ length: count }, (_, index) => ({
    x: base.x + (index - (count - 1) / 2) * step,
    y: base.y,
    width: card.width || 54,
    height: card.height || 75,
  }));
}

/** 当前这一轮里已经表示「不出」的玩家，用来在头像旁显示提示。 */
function passedPlayersFor(game: GameState): Set<number> {
  const passed = new Set<number>();
  if (!game.lastPlay) return passed;
  let lastPlayIndex = -1;
  for (let index = game.history.length - 1; index >= 0; index--) {
    if (game.history[index]!.kind === "play") {
      lastPlayIndex = index;
      break;
    }
  }
  for (let index = lastPlayIndex + 1; index < game.history.length; index++) {
    const entry = game.history[index]!;
    if (entry.kind === "pass") passed.add(entry.player);
  }
  return passed;
}

/** 提示顺序：先普通牌型再炸弹，先大牌型再小牌型。 */
function compareHints(a: PlayOption, b: PlayOption): number {
  const aBomb = isBombLike(a.pattern) ? 1 : 0;
  const bBomb = isBombLike(b.pattern) ? 1 : 0;
  if (aBomb !== bBomb) return aBomb - bBomb;
  if (a.cards.length !== b.cards.length) return b.cards.length - a.cards.length;
  return a.pattern.mainRank - b.pattern.mainRank;
}

export default function App() {
  const [boot] = useState(() => {
    const saved = loadSavedGame();
    if (saved) {
      return {
        app: saved,
        restorePrompt: saved.game.phase !== "finished",
        restored: true,
      };
    }
    return { app: createInitialAppState(), restorePrompt: false, restored: false };
  });
  const [app, dispatch] = useReducer(appReducer, boot.app);
  const { game, session, players, dealId } = app;
  const [selected, setSelected] = useState<number[]>([]);
  const [preview, setPreview] = useState<CandidateSession | null>(null);
  const [locked, setLocked] = useState<CandidateSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hintCursor, setHintCursor] = useState(0);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(loadAudioSettings);
  const [touchUi] = useState(prefersTouchControls);
  const twoRowHandLayout = useMediaQuery(TWO_ROW_HAND_QUERY);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [restorePrompt, setRestorePrompt] = useState(boot.restorePrompt);
  const [assetsReady, setAssetsReady] = useState(false);
  const [assetProgress, setAssetProgress] = useState<AssetLoadProgress>({
    done: 0,
    total: ASSET_TOTAL,
    group: "准备牌局",
  });
  const [assetError, setAssetError] = useState<string | null>(null);

  const humanTurn = game.phase !== "finished" && game.currentPlayer === HUMAN;
  const deckKey = `${dealId}:${game.seed}:${game.redeals}`;
  const turnKey = `${deckKey}:${game.phase}:${game.currentPlayer}:${game.history.length}`;
  const isBotTurn = game.phase !== "finished" && game.currentPlayer !== HUMAN;
  const playerNames: readonly string[] = players.map((player) => player.name);

  const [dealAnimationKey, setDealAnimationKey] = useState<string | null>(null);
  const [playEffect, setPlayEffect] = useState<PlayEffect | null>(null);
  const [playFlight, setPlayFlight] = useState<PlayFlight | null>(null);
  const [showVictory, setShowVictory] = useState(false);
  const dealing = dealAnimationKey !== null;
  const canSelect =
    assetsReady &&
    humanTurn &&
    game.phase === "playing" &&
    !dealing &&
    !restorePrompt &&
    !playFlight;

  const audioMenuRef = useRef<HTMLDivElement>(null);
  const assetLoadStarted = useRef(false);
  const assetLoading = useRef(false);
  const initialDealPending = useRef(!boot.restored);
  const lastDealKey = useRef(deckKey);
  const lastDealSoundKey = useRef<string | null>(null);
  const lastHistoryKey = useRef<string | null>(
    boot.restored ? `${deckKey}:${game.history.length}` : null,
  );
  const lastFinishKey = useRef<string | null>(
    boot.restored ? `${deckKey}:${game.history.length}` : null,
  );
  // 出场白只在真正的新一局（下一局/重新开局）播放；恢复存档和对局中的重新发牌不重播。
  const introRoundRef = useRef<number | null>(boot.restored ? dealId : null);
  const hoverTimerRef = useRef<number | null>(null);
  const hoverCardRef = useRef<number | null>(null);
  const touchHoldRef = useRef<{ card: number; timer: number } | null>(null);
  const lastLongPressRef = useRef(0);

  function clearHoverTimer(): void {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }

  function clearTouchHold(): void {
    if (touchHoldRef.current !== null) {
      window.clearTimeout(touchHoldRef.current.timer);
      touchHoldRef.current = null;
    }
  }

  function runAssetPreload(): void {
    if (assetLoading.current) return;
    assetLoading.current = true;
    setAssetError(null);
    setAssetProgress({ done: 0, total: ASSET_TOTAL, group: "准备牌局" });
    void preloadGameAssets((progress) => setAssetProgress(progress))
      .then(() => {
        if (initialDealPending.current) {
          initialDealPending.current = false;
          setDealAnimationKey(deckKey);
        }
        setAssetsReady(true);
      })
      .catch((caught) => {
        setAssetError(errorMessage(caught));
      })
      .finally(() => {
        assetLoading.current = false;
      });
  }

  useEffect(() => {
    if (assetLoadStarted.current) return;
    assetLoadStarted.current = true;
    runAssetPreload();
  }, []);

  // 每次轮次、阶段或牌局变化时清空选择、候选与错误提示
  useEffect(() => {
    clearHoverTimer();
    clearTouchHold();
    hoverCardRef.current = null;
    setSelected([]);
    setPreview(null);
    setLocked(null);
    setError(null);
    setHintCursor(0);
  }, [turnKey]);

  // 离开手牌区或不能操作时，取消未锁定的悬停候选。
  useEffect(() => {
    if (canSelect) return;
    clearHoverTimer();
    hoverCardRef.current = null;
    setPreview(null);
    setLocked(null);
  }, [canSelect]);

  useEffect(() => {
    return () => {
      clearHoverTimer();
      clearTouchHold();
    };
  }, []);

  // 首次点击/按键后才允许播放动态音频；之后的点击也用于恢复被浏览器暂停的 BGM
  useEffect(() => {
    const unlock = (): void => audio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    audio.configure(audioSettings);
    saveAudioSettings(audioSettings);
  }, [audioSettings]);

  useEffect(() => {
    if (!audioMenuOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent): void => {
      if (!(event.target instanceof Node)) return;
      if (!audioMenuRef.current?.contains(event.target)) setAudioMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer, true);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer, true);
  }, [audioMenuOpen]);

  // 自动保存当前牌局；下一次启动时再决定是继续还是重新开始。
  useEffect(() => {
    if (!assetsReady) return;
    saveGameState(app);
  }, [app, assetsReady]);

  // 新的一局 / 重新发牌 / 重新开局：触发约 2 秒的发牌动画。
  useLayoutEffect(() => {
    if (lastDealKey.current === deckKey) return;
    lastDealKey.current = deckKey;
    setDealAnimationKey(deckKey);
    setPlayEffect(null);
    setPlayFlight(null);
    setShowVictory(false);
  }, [deckKey]);

  // 发牌动画计时与发牌音效。
  useEffect(() => {
    if (!dealAnimationKey) return;
    if (lastDealSoundKey.current !== dealAnimationKey) {
      lastDealSoundKey.current = dealAnimationKey;
      audio.playDeal();
    }
    const timer = window.setTimeout(() => setDealAnimationKey(null), DEAL_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [dealAnimationKey]);

  // 每局开局按 1、2 号机器人的顺序播一次角色出场白。首次进入时音频通常尚未解锁，
  // AudioDirector 会先记住，等玩家第一次点击/按键后再播放。
  useEffect(() => {
    if (!assetsReady || restorePrompt) return;
    if (introRoundRef.current === dealId) return;
    introRoundRef.current = dealId;
    if (!audioSettings.voice) return;
    audio.playCharacterIntros(introIdsForPlayers(players));
  }, [assetsReady, restorePrompt, dealId, players, audioSettings.voice]);

  // 出牌 / 不出 / 叫分的声音与语音
  useEffect(() => {
    // 出牌飞行动画结束、真实出牌显示后才开始语音、音效和牌型特效。
    if (playFlight) return;
    const key = `${deckKey}:${game.history.length}`;
    if (lastHistoryKey.current === key) return;
    lastHistoryKey.current = key;
    const last = game.history[game.history.length - 1];
    if (!last) return;
    if (last.kind === "bid") {
      audio.playBid();
    } else if (last.kind === "double") {
      if (typeof last.doubled === "boolean") {
        audio.playDouble(
          last.doubled,
          voiceIdForPlayer(last.player, players, audioSettings.selfVoiceId),
        );
      }
    } else if (last.kind === "pass") {
      audio.playPass(voiceIdForPlayer(last.player, players, audioSettings.selfVoiceId));
    } else if (last.pattern) {
      audio.playPattern(
        last.pattern,
        voiceIdForPlayer(last.player, players, audioSettings.selfVoiceId),
      );
      if (game.phase !== "finished") {
        const effectKind = specialEffectForPattern(last.pattern);
        if (effectKind) {
          setPlayEffect({
            kind: effectKind,
            label: patternLabel(last.pattern),
            id: key,
          });
        }
      }
    }
  }, [deckKey, game.history, game.phase, players, audioSettings.selfVoiceId, playFlight]);

  // 一局结束的胜负音效
  useEffect(() => {
    // 最后一手牌也要先飞到中央，再弹出结算。
    if (playFlight) return;
    if (game.phase !== "finished" || !game.settlement) return;
    const key = `${deckKey}:${game.history.length}`;
    if (lastFinishKey.current === key) return;
    lastFinishKey.current = key;
    const humanWon =
      (game.settlement.winner === "landlord") === (game.landlord === HUMAN);
    audio.playResult(humanWon);
    setPlayEffect(null);
    if (humanWon) setShowVictory(true);
  }, [deckKey, game.phase, game.settlement, game.landlord, game.history.length, playFlight]);

  // 特殊牌型的全屏特效：持续时间由牌型决定。
  useEffect(() => {
    if (!playEffect) return;
    const timer = window.setTimeout(
      () => setPlayEffect(null),
      SPECIAL_EFFECT_DURATION[playEffect.kind],
    );
    return () => window.clearTimeout(timer);
  }, [playEffect]);

  // 赢牌烟花。
  useEffect(() => {
    if (!showVictory) return;
    const timer = window.setTimeout(() => setShowVictory(false), VICTORY_EFFECT_MS);
    return () => window.clearTimeout(timer);
  }, [showVictory]);

  // 机器人自动行动；它们只能拿到自己的 PlayerView
  useEffect(() => {
    if (!assetsReady || !isBotTurn || restorePrompt || dealing || playEffect || playFlight) return;
    const timer = window.setTimeout(() => {
      const player = game.currentPlayer;
      const action = chooseBotAction(getObservation(game, player));
      const nextGame = applyAction(game, action);
      if (action.type === "play") {
        setPlayFlight({
          id: `${dealId}:${game.seed}:${game.redeals}:${game.history.length}:bot`,
          player,
          cards: action.cards,
          sources: botPlaySources(player, action.cards.length),
        });
      }
      dispatch({ type: "game", dealId, game: nextGame });
    }, game.phase === "playing" ? BOT_PLAY_DELAY_MS : BOT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [game, isBotTurn, dealId, restorePrompt, dealing, playEffect, playFlight, assetsReady]);

  const hints = useMemo<PlayOption[]>(() => {
    if (game.phase !== "playing" || game.currentPlayer !== HUMAN) return [];
    const previous = game.lastPlay?.pattern ?? null;
    return generatePlays(game.hands[HUMAN], previous).sort(compareHints);
  }, [game]);

  const humanCannotBeat =
    canSelect && game.lastPlay !== null && hints.length === 0;

  // 手里没有能压过上一手的牌时自动不出；等待 1 秒，避免牌桌突然连续跳过。
  useEffect(() => {
    if (!humanCannotBeat) return;
    const timer = window.setTimeout(() => act({ type: "pass" }), AUTO_PASS_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [humanCannotBeat, game]);

  const selectedPattern = useMemo(() => parsePattern(selected), [selected]);
  const canPlaySelected =
    selected.length > 0 &&
    selectedPattern !== null &&
    (!game.lastPlay || beats(selectedPattern, game.lastPlay.pattern));
  const activeCandidateSession = locked ?? preview;
  const activeCandidates = activeCandidateSession?.candidates ?? [];
  const activeCandidateIndex = activeCandidateSession?.index ?? 0;
  const activeAutoCandidate = activeCandidates[activeCandidateIndex] ?? null;
  const activeAnchor = activeCandidateSession?.anchor ?? null;
  const previewCards =
    !locked && preview ? (preview.candidates[preview.index]?.cards ?? []) : [];
  const handCards = game.hands[HUMAN];
  const twoRowHand = twoRowHandLayout && handCards.length > 10;
  const handTopCount = Math.ceil(handCards.length / 2);
  const handRows = twoRowHand
    ? [handCards.slice(0, handTopCount), handCards.slice(handTopCount)]
    : null;

  function renderHumanInfo(extraClass = "") {
    return (
      <div
        className={["human-info", extraClass, humanTurn ? "is-current" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        <PlayerAvatar role={humanRole} />
        <div className="player-identity">
          <div className="player-name-row">
            <span className="player-name">{playerNames[HUMAN]}</span>
            {humanRole && (
              <span className={`role-tag role-tag--${humanRole}`}>
                {humanRole === "landlord" ? "地主" : "农民"}
              </span>
            )}
          </div>
          <div className="player-meta">
            <span className="player-score">积分 {session.balances[HUMAN]}</span>
            <span className="player-record">
              胜 {session.wins[HUMAN]} 负 {session.losses[HUMAN]}
            </span>
          </div>
        </div>
        <div className="human-status">
          <span className="count-badge">{game.hands[HUMAN].length} 张</span>
          {game.phase === "bidding" && (
            <span className="bid-status">
              {game.bids[HUMAN] !== null && game.bids[HUMAN] !== undefined
                ? game.bids[HUMAN] === 0
                  ? "不叫"
                  : `叫 ${game.bids[HUMAN]} 分`
                : humanTurn
                  ? "叫分中…"
                  : "等待叫分"}
            </span>
          )}
          {game.phase === "doubling" && (
            <span className="bid-status">{humanTurn ? "选择加倍…" : "等待加倍"}</span>
          )}
          {game.phase === "playing" && passedPlayers.has(HUMAN) && (
            <span className="pass-badge">不出</span>
          )}
        </div>
        {humanTurn && <span className="turn-dot" aria-hidden="true" />}
      </div>
    );
  }

  function renderHandCard(card: number) {
    return (
      <PlayingCard
        key={card}
        card={card}
        interactive={canSelect}
        selected={selected.includes(card)}
        preview={previewCards.includes(card)}
        anchor={activeAnchor === card}
        onClick={handleCardClick}
        onPointerEnter={handleCardHover}
        onPointerDown={handleCardPointerDown}
        onPointerUp={clearTouchHold}
        onPointerCancel={clearTouchHold}
      />
    );
  }
  const hidePreviewSimple =
    !locked &&
    activeAutoCandidate !== null &&
    isPlainSimpleCandidate(activeAutoCandidate);
  const activeBarEntries = activeCandidates
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => !(hidePreviewSimple && candidate === activeAutoCandidate));
  const activeBarOrdinal = activeBarEntries.findIndex(
    (entry) => entry.index === activeCandidateIndex,
  );

  // 两家都不出后 lastPlay 会被清空；此时把上一手从历史里取出来做提示
  const previousPlay = useMemo(() => {
    if (game.lastPlay) return null;
    for (let index = game.history.length - 1; index >= 0; index--) {
      const entry = game.history[index]!;
      if (entry.kind === "play" && entry.cards && entry.pattern) {
        return { player: entry.player, cards: entry.cards, pattern: entry.pattern };
      }
    }
    return null;
  }, [game.lastPlay, game.history]);

  const humanRole = roleFor(game, HUMAN);
  const passedPlayers = passedPlayersFor(game);
  const baseScore = game.landlord === null ? null : game.highestBid;
  const multiplier =
    game.phase === "finished" && game.settlement
      ? game.settlement.multiplier
      : 2 ** (game.bombCount + game.rocketCount) * (game.doubled ? 2 : 1);
  const multiplierLabel =
    game.landlord === null ? "—" : game.phase === "doubling" ? "待定" : `×${multiplier}`;
  const shaking = playEffect?.kind === "bomb" || playEffect?.kind === "rocket";

  const statusText =
    restorePrompt
      ? "等待确认上一局"
      : dealing
        ? "正在发牌…"
        : playFlight
          ? playFlight.player === HUMAN
            ? "正在出牌…"
            : `${playerNames[playFlight.player]} 正在出牌…`
          : game.phase === "finished"
            ? "本局结束"
            : game.phase === "bidding"
              ? humanTurn
                ? "轮到你叫分"
                : `${playerNames[game.currentPlayer]} 正在叫分…`
              : game.phase === "doubling"
                ? humanTurn
                  ? "请选择是否加倍"
                  : `${playerNames[game.currentPlayer]} 正在考虑是否加倍…`
                : humanTurn
                  ? "轮到你出牌"
                  : `${playerNames[game.currentPlayer]} 正在出牌…`;

  const selectionText = (() => {
    if (humanCannotBeat) return "要不起，1 秒后自动不出";
    if (preview && !locked) {
      if (preview.candidates.length === 0) {
        return game.lastPlay
          ? "要不起：没有能压过上一手的合法牌型"
          : "没有合法的出牌候选";
      }
      const candidate = preview.candidates[preview.index];
      if (candidate) {
        if (activeBarOrdinal < 0) {
          return candidate.pendingAttachment
            ? `预选 ${candidate.label}（待带牌；点击锁定）`
            : activeBarEntries.length > 0
              ? `预选 ${candidate.label}（点击锁定；Tab/滚轮切换其他牌型）`
              : `预选 ${candidate.label}（点击锁定）`;
        }
        return candidate.pendingAttachment
          ? `候选 ${activeBarOrdinal + 1}/${activeBarEntries.length}：${candidate.label}（待带牌；点击锁定）`
          : `候选 ${activeBarOrdinal + 1}/${activeBarEntries.length}：${candidate.label}（点击锁定，滚轮/右键/Tab 切换）`;
      }
    }
    if (locked) {
      const candidate = locked.candidates[locked.index];
      if (candidate) {
        const ordinal = activeBarOrdinal >= 0 ? activeBarOrdinal : locked.index;
        return candidate.pendingAttachment
          ? touchUi
            ? `已锁定 ${ordinal + 1}/${activeBarEntries.length}：${candidate.label}（待带牌，点击手牌补带）`
            : `已锁定 ${ordinal + 1}/${activeBarEntries.length}：${candidate.label}（待带牌，点击手牌补带；Esc 取消）`
          : touchUi
            ? `已锁定 ${ordinal + 1}/${activeBarEntries.length}：${candidate.label}（点击候选切换，点击牌面增减）`
            : `已锁定 ${ordinal + 1}/${activeBarEntries.length}：${candidate.label}（点击牌面可增减，Esc 取消）`;
      }
    }
    if (selected.length === 0) {
      return touchUi
        ? "点击手牌选择；长按牌面查看候选"
        : "悬停手牌查看候选，点击牌面锁定";
    }
    if (!selectedPattern) return "所选牌不构成合法牌型";
    if (game.lastPlay && !beats(selectedPattern, game.lastPlay.pattern)) {
      return `这手${patternLabel(selectedPattern)}压不过上一手`;
    }
    return `已选：${patternLabel(selectedPattern)}`;
  })();

  const feedbackText =
    restorePrompt
      ? ""
      : dealing
        ? "发牌中…"
        : playFlight
          ? "出牌中…"
          : game.phase === "finished"
            ? ""
            : game.phase === "bidding"
              ? humanTurn
                ? "叫分越高，成为地主后的底分越高"
                : `等待 ${playerNames[game.currentPlayer]} 叫分…`
              : game.phase === "doubling"
                ? humanTurn
                  ? "加倍后本局分数 ×2；不加倍保持原倍数"
                  : `等待 ${playerNames[game.currentPlayer]} 决定是否加倍…`
                : humanTurn
                  ? selectionText
                  : `等待 ${playerNames[game.currentPlayer]} 出牌…`;

  const bidScores: BidScore[] = [];
  if (game.phase === "bidding" && humanTurn && !dealing && !restorePrompt) {
    bidScores.push(0);
    for (let score = game.highestBid + 1; score <= 3; score++) {
      bidScores.push(score as BidScore);
    }
  }

  function resetAutoSelection(): void {
    clearHoverTimer();
    clearTouchHold();
    hoverCardRef.current = null;
    setPreview(null);
    setLocked(null);
  }

  function resetRoundUi(): void {
    resetAutoSelection();
    setSelected([]);
    setError(null);
    setHintCursor(0);
  }

  function act(action: Action): void {
    if (!assetsReady || dealing || restorePrompt || playFlight) return;
    try {
      const nextGame = applyAction(game, action);
      if (action.type === "play") {
        setPlayFlight({
          id: `${dealId}:${game.seed}:${game.redeals}:${game.history.length}:human`,
          player: HUMAN,
          cards: action.cards,
          sources: humanPlaySources(action.cards),
        });
      }
      dispatch({ type: "game", dealId, game: nextGame });
      resetRoundUi();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  function toggleManualCard(card: number): void {
    setSelected((previous) =>
      previous.includes(card) ? previous.filter((item) => item !== card) : [...previous, card],
    );
  }

  function visibleBarEntries(
    session: CandidateSession,
    isLocked: boolean,
  ): { candidate: AutoPlayCandidate; index: number }[] {
    const current = session.candidates[session.index] ?? null;
    const hide = !isLocked && current !== null && isPlainSimpleCandidate(current);
    return session.candidates
      .map((candidate, index) => ({ candidate, index }))
      .filter(({ candidate }) => !(hide && candidate === current));
  }

  function switchPreviewCandidate(index: number): void {
    const current = preview;
    if (!current?.candidates[index]) return;
    setPreview({ ...current, index });
    setError(null);
    setHintCursor(0);
  }

  function switchLockedCandidate(index: number): void {
    const current = locked;
    const candidate = current?.candidates[index];
    if (!current || !candidate) return;
    setSelected(candidate.cards);
    setLocked({ ...current, index });
    setError(null);
    setHintCursor(0);
  }

  function moveCandidate(delta: number): void {
    const session = locked ?? preview;
    if (!session) return;
    const entries = visibleBarEntries(session, Boolean(locked));
    if (entries.length === 0) return;
    const currentPosition = entries.findIndex((entry) => entry.index === session.index);
    const nextPosition =
      currentPosition < 0
        ? delta > 0
          ? 0
          : entries.length - 1
        : (currentPosition + delta + entries.length) % entries.length;
    const nextIndex = entries[nextPosition]!.index;
    if (locked) switchLockedCandidate(nextIndex);
    else if (preview) switchPreviewCandidate(nextIndex);
  }

  function chooseBarCandidate(ordinal: number): void {
    const session = locked ?? preview;
    if (!session) return;
    const entry = visibleBarEntries(session, Boolean(locked))[ordinal];
    if (!entry) return;
    if (locked) switchLockedCandidate(entry.index);
    else if (preview) switchPreviewCandidate(entry.index);
  }

  function lockPreviewCandidate(index: number): void {
    const current = preview;
    const candidate = current?.candidates[index];
    if (!current || !candidate) return;
    clearHoverTimer();
    setSelected(candidate.cards);
    setLocked({ ...current, index });
    setPreview(null);
    setError(null);
    setHintCursor(0);
  }

  function handleCandidateClick(index: number): void {
    if (!canSelect) return;
    if (locked) {
      if (index === locked.index) {
        // 再点当前候选解除锁定，保留候选条与预选状态。
        setSelected([]);
        setLocked(null);
        setPreview(locked);
        setError(null);
        setHintCursor(0);
        return;
      }
      switchLockedCandidate(index);
      return;
    }
    if (preview) lockPreviewCandidate(index);
  }

  function candidatePlaysFor(
    card: number,
    preference: AnchorPreference,
  ): AutoPlayCandidate[] {
    return candidatesForAnchor(
      game.hands[HUMAN],
      game.lastPlay?.pattern ?? null,
      card,
      { allPlays: hints, preference },
    );
  }

  function handleCardHover(
    card: number,
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void {
    if (event.pointerType === "touch") return;
    if (!canSelect || selected.length > 0 || locked) return;
    clearHoverTimer();
    hoverCardRef.current = card;
    const preference: AnchorPreference = event.altKey
      ? "simple"
      : event.shiftKey
        ? "long"
        : null;
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      setPreview({ anchor: card, candidates: candidatePlaysFor(card, preference), index: 0 });
    }, HOVER_DELAY_MS);
  }

  function handleCardPointerDown(
    card: number,
    event: ReactPointerEvent<HTMLButtonElement>,
  ): void {
    // 新的一次触摸/点击开始，清掉上一次长按抑制；确保不会误吞下一次点击。
    lastLongPressRef.current = 0;
    if (event.pointerType !== "touch") return;
    if (!canSelect || selected.length > 0 || locked || preview) return;
    clearTouchHold();
    const timer = window.setTimeout(() => {
      touchHoldRef.current = null;
      if (!canSelect) return;
      const candidates = candidatePlaysFor(card, null);
      if (candidates.length === 0) return;
      lastLongPressRef.current = Date.now();
      setSelected(candidates[0].cards);
      setLocked({ anchor: card, candidates, index: 0 });
      setPreview(null);
      setError(null);
      setHintCursor(0);
    }, 420);
    touchHoldRef.current = { card, timer };
  }

  function handleCardClick(
    card: number,
    event: ReactMouseEvent<HTMLButtonElement>,
  ): void {
    if (!canSelect) return;
    if (lastLongPressRef.current !== 0) {
      lastLongPressRef.current = 0;
      return;
    }
    setError(null);
    if (event.ctrlKey || event.metaKey) {
      const base = preview?.candidates[preview.index]?.cards ?? selected;
      resetAutoSelection();
      setHintCursor(0);
      setSelected(
        base.includes(card)
          ? base.filter((item) => item !== card)
          : [...base, card],
      );
      return;
    }
    if (locked) {
      // 锁定后仍可逐张增减：单击任意牌面即进入手动调整。
      clearHoverTimer();
      hoverCardRef.current = null;
      setLocked(null);
      setPreview(null);
      setHintCursor(0);
      toggleManualCard(card);
      return;
    }
    if (preview) {
      if (preview.candidates.length === 0) {
        clearHoverTimer();
        setPreview(null);
        setHintCursor(0);
        toggleManualCard(card);
        return;
      }
      lockPreviewCandidate(preview.index);
      return;
    }
    clearHoverTimer();
    hoverCardRef.current = null;
    setHintCursor(0);
    toggleManualCard(card);
  }

  function handleHandPointerLeave(): void {
    clearHoverTimer();
    clearTouchHold();
    hoverCardRef.current = null;
    if (!locked) setPreview(null);
  }

  function handleHandWheel(event: ReactWheelEvent<HTMLDivElement>): void {
    if (!canSelect) return;
    const session = locked ?? preview;
    if (!session || session.candidates.length <= 1 || event.deltaY === 0) return;
    moveCandidate(event.deltaY > 0 ? 1 : -1);
  }

  function handleHandContextMenu(event: ReactMouseEvent<HTMLDivElement>): void {
    if (!canSelect) return;
    // 触屏长按只用来出候选，不打开浏览器菜单，也不切换候选。
    if (touchUi) {
      event.preventDefault();
      return;
    }
    const session = locked ?? preview;
    if (!session || session.candidates.length === 0) return;
    event.preventDefault();
    if (session.candidates.length > 1) moveCandidate(1);
  }

  function handleHint(): void {
    if (!canSelect) return;
    resetAutoSelection();
    if (hints.length === 0) {
      setSelected([]);
      setError("没有能压过上一手的牌");
      return;
    }
    const hint = hints[hintCursor % hints.length]!;
    setSelected(hint.cards);
    setHintCursor((cursor) => (cursor + 1) % hints.length);
    setError(null);
  }

  function handleNextRound(): void {
    audio.stopVoice();
    setPlayEffect(null);
    setPlayFlight(null);
    setShowVictory(false);
    dispatch({ type: "next-round" });
    resetRoundUi();
  }

  function handleRestartSession(): void {
    audio.stopVoice();
    setRestorePrompt(false);
    setPlayEffect(null);
    setPlayFlight(null);
    setShowVictory(false);
    dispatch({ type: "restart-session" });
    resetRoundUi();
  }

  function handleContinueSaved(): void {
    setRestorePrompt(false);
    resetRoundUi();
  }

  function handleRestartSaved(): void {
    audio.stopVoice();
    setRestorePrompt(false);
    setPlayEffect(null);
    setPlayFlight(null);
    setShowVictory(false);
    dispatch({ type: "restart-session" });
    resetRoundUi();
  }

  // 候选条开启时，用键盘快速切换；Esc 取消锁定或清空选择。
  useEffect(() => {
    if (!canSelect) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        if (!preview && !locked && selected.length === 0) return;
        event.preventDefault();
        resetAutoSelection();
        setSelected([]);
        setError(null);
        setHintCursor(0);
        return;
      }
      const session = locked ?? preview;
      if (!session || session.candidates.length === 0) return;
      if (event.key === "Tab") {
        event.preventDefault();
        moveCandidate(event.shiftKey ? -1 : 1);
        return;
      }
      if (/^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1;
        if (index < session.candidates.length) {
          event.preventDefault();
          chooseBarCandidate(index);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canSelect, preview, locked, selected]);

  // Alt/Shift 松开或按下时，让当前悬停候选立即切换“简单牌型/长牌型”偏好。
  useEffect(() => {
    if (!canSelect) return;
    const onModifier = (event: KeyboardEvent): void => {
      if (event.key !== "Alt" && event.key !== "Shift") return;
      if (event.repeat || locked || selected.length > 0) return;
      const card = hoverCardRef.current;
      if (card === null) return;
      const preference: AnchorPreference = event.altKey
        ? "simple"
        : event.shiftKey
          ? "long"
          : null;
      clearHoverTimer();
      setPreview({ anchor: card, candidates: candidatePlaysFor(card, preference), index: 0 });
    };
    window.addEventListener("keydown", onModifier);
    window.addEventListener("keyup", onModifier);
    return () => {
      window.removeEventListener("keydown", onModifier);
      window.removeEventListener("keyup", onModifier);
    };
  }, [canSelect, locked, selected, game, hints]);

  if (!assetsReady) {
    return (
      <LoadingScreen
        progress={assetProgress}
        error={assetError}
        onRetry={runAssetPreload}
      />
    );
  }

  return (
    <div
      className={["app", dealing ? "is-dealing" : "", shaking ? "is-shaking" : ""]
        .concat(playFlight ? "is-play-flying" : "")
        .filter(Boolean)
        .join(" ")}
    >
      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div className="brand-text">
            <h1>斗地主</h1>
            <span>单机版 · 三人标准局</span>
          </div>
        </div>

        <div className="score-strip">
          <div className="score-chip">
            <span>底分</span>
            <strong>{baseScore ?? "—"}</strong>
          </div>
          <div className="score-chip">
            <span>炸弹 / 王炸</span>
            <strong>{game.bombCount + game.rocketCount}</strong>
          </div>
          <div className="score-chip">
            <span>倍数</span>
            <strong>{multiplierLabel}</strong>
          </div>
        </div>

        <div className="topbar-right">
          <span className="turn-status" aria-live="polite">
            {statusText}
          </span>

          <div className="audio-menu" ref={audioMenuRef}>
            <button
              type="button"
              className="btn btn--ghost audio-trigger"
              aria-expanded={audioMenuOpen}
              aria-controls="audio-panel"
              onClick={() => setAudioMenuOpen((open) => !open)}
            >
              声音
            </button>
            {audioMenuOpen && (
              <div className="audio-panel" id="audio-panel">
                <div className="audio-panel-title">声音设置</div>
                <label className="audio-option">
                  <span>背景音乐</span>
                  <input
                    type="checkbox"
                    checked={audioSettings.music}
                    onChange={(event) =>
                      setAudioSettings((current) => ({
                        ...current,
                        music: event.target.checked,
                      }))
                    }
                  />
                </label>
                <label className="audio-option">
                  <span>打牌音效</span>
                  <input
                    type="checkbox"
                    checked={audioSettings.sfx}
                    onChange={(event) =>
                      setAudioSettings((current) => ({
                        ...current,
                        sfx: event.target.checked,
                      }))
                    }
                  />
                </label>
                <label className="audio-option">
                  <span>人声播报</span>
                  <input
                    type="checkbox"
                    checked={audioSettings.voice}
                    onChange={(event) =>
                      setAudioSettings((current) => ({
                        ...current,
                        voice: event.target.checked,
                      }))
                    }
                  />
                </label>
                <fieldset className="voice-picker" disabled={!audioSettings.voice}>
                  <legend>我的声音</legend>
                  <label className="voice-option">
                    <input
                      type="radio"
                      name="self-voice-id"
                      value="tide"
                      checked={audioSettings.selfVoiceId === "tide"}
                      onChange={() =>
                        setAudioSettings((current) => ({ ...current, selfVoiceId: "tide" }))
                      }
                    />
                    男声 · 暗潮
                  </label>
                  <label className="voice-option">
                    <input
                      type="radio"
                      name="self-voice-id"
                      value="stella"
                      checked={audioSettings.selfVoiceId === "stella"}
                      onChange={() =>
                        setAudioSettings((current) => ({ ...current, selfVoiceId: "stella" }))
                      }
                    />
                    女声 · 海星
                  </label>
                </fieldset>
                <p className="audio-note">
                  其他玩家各用自己角色的专属声线。
                </p>
                <p className="audio-note">语音为本地预生成文件</p>
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn btn--ghost"
            title="清零积分和战绩，重新开始"
            onClick={handleRestartSession}
          >
            重新开局
          </button>
        </div>
      </header>

      <main className="board">
        <section className="top-row">
          <PlayerPanel
            name={playerNames[2]!}
            side="left"
            role={roleFor(game, 2)}
            balance={session.balances[2]!}
            wins={session.wins[2]!}
            losses={session.losses[2]!}
            cardCount={game.hands[2].length}
            isCurrent={game.phase !== "finished" && game.currentPlayer === 2}
            bidding={game.phase === "bidding"}
            bid={game.bids[2] ?? null}
            passed={passedPlayers.has(2)}
            phase={game.phase}
          />

          <div className="bottom-cards">
            <span className="bottom-label">底牌</span>
            <div className="bottom-card-row">
              {game.phase === "bidding"
                ? Array.from({ length: 3 }, (_, index) => <CardBack key={index} size="sm" />)
                : game.bottom.map((card) => <PlayingCard key={card} card={card} size="sm" />)}
            </div>
          </div>

          <PlayerPanel
            name={playerNames[1]!}
            side="right"
            role={roleFor(game, 1)}
            balance={session.balances[1]!}
            wins={session.wins[1]!}
            losses={session.losses[1]!}
            cardCount={game.hands[1].length}
            isCurrent={game.phase !== "finished" && game.currentPlayer === 1}
            bidding={game.phase === "bidding"}
            bid={game.bids[1] ?? null}
            passed={passedPlayers.has(1)}
            phase={game.phase}
          />
        </section>

        <section className="table-center">
          {game.phase === "bidding" ? (
            <div className="bidding-center">
              {game.redeals > 0 && game.history.length === 0 && (
                <div className="redeal-notice">三家都不叫，已重新发牌</div>
              )}
              <div className="bidding-order" aria-label="叫分情况">
                {game.bidOrder.map((player) => {
                  const bid = game.bids[player] ?? null;
                  return (
                    <div
                      key={player}
                      className={`bid-entry ${player === game.currentPlayer ? "is-current" : ""}`}
                    >
                      <span className="bid-entry-name">{playerNames[player]}</span>
                      <span className="bid-entry-value">
                        {bid === null
                          ? player === game.currentPlayer
                            ? "正在考虑…"
                            : "等待"
                          : bid === 0
                            ? "不叫"
                            : `叫 ${bid} 分`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="bidding-tip">叫分最高者成为地主，拿走三张底牌</div>
            </div>
          ) : game.phase === "doubling" ? (
            <div className="doubling-center">
              <div className="doubling-kicker">地主已定 · 加倍阶段</div>
              <div className="doubling-title">
                {humanTurn ? "你要加倍吗？" : `${playerNames[game.currentPlayer]} 正在考虑是否加倍…`}
              </div>
              <div className="doubling-tip">加倍后本局分数 ×2</div>
            </div>
          ) : game.lastPlay ? (
            <div className="last-play">
              <div className="last-play-caption">
                <span className="last-play-player">{playerNames[game.lastPlay.player]}</span>
                <span className="last-play-type">{patternLabel(game.lastPlay.pattern)}</span>
              </div>
              <div className={playedCardsClassName(game.lastPlay.cards.length)}>
                {game.lastPlay.cards.map((card) => (
                  <PlayingCard key={card} card={card} size="sm" />
                ))}
              </div>
            </div>
          ) : (
            <div className="round-start">
              <div className="round-start-title">新一轮</div>
              <div className="round-start-sub">
                {game.phase === "playing" ? `${playerNames[game.currentPlayer]} 先出牌` : ""}
              </div>
              {previousPlay && game.phase === "playing" && (
                <div className="previous-play">
                  <div className="previous-play-caption">
                    上一手 · {playerNames[previousPlay.player]} ·{" "}
                    {patternLabel(previousPlay.pattern)}
                  </div>
                  <div
                    className={`${playedCardsClassName(previousPlay.cards.length)} previous-cards`}
                  >
                    {previousPlay.cards.map((card) => (
                      <PlayingCard key={card} card={card} size="sm" />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="human-zone">
          <div
            className="hand-picker"
            onPointerLeave={handleHandPointerLeave}
            onWheel={handleHandWheel}
            onContextMenu={handleHandContextMenu}
          >
            {canSelect && activeBarEntries.length > 0 && (
              <div className="candidate-bar" role="group" aria-label="可选出牌候选">
                {activeBarEntries.map(({ candidate, index }, ordinal) => (
                  <button
                    key={`${ordinal}:${candidate.pattern.type}:${candidate.pattern.mainRank}:${candidate.cards.join(".")}`}
                    type="button"
                    className={[
                      "candidate",
                      index === activeCandidateIndex ? "is-current" : "",
                      candidate.isBomb ? "is-bomb" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-pressed={index === activeCandidateIndex}
                    onClick={() => handleCandidateClick(index)}
                  >
                    <span className="candidate-index">{ordinal + 1}</span>
                    <span>{candidate.label}</span>
                  </button>
                ))}
              </div>
            )}
            {renderHumanInfo()}


              <div
                className={[
                  "hand",
                  handCards.length > 17 ? "hand--large" : "",
                  twoRowHand ? "hand--two-row" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ "--hand-count": handCards.length } as CSSProperties}
                role="group"
                aria-label="你的手牌"
              >
                {handRows
                  ? handRows.map((row, rowIndex) => (
                      <div
                        key={rowIndex}
                        className="hand-row"
                        style={{ "--hand-count": row.length } as CSSProperties}
                      >
                        {row.map(renderHandCard)}
                      </div>
                    ))
                  : handCards.map(renderHandCard)}
              </div>
          </div>

          <div className={`feedback ${error ? "is-error" : ""}`} role="status">
            {error ?? feedbackText}
          </div>

          <div className="controls">
            {renderHumanInfo("human-info--landscape")}
            <div className="control-buttons">
            {bidScores.map((score) => (
              <button
                key={score}
                type="button"
                className={`btn ${score === 0 ? "btn--ghost" : "btn--primary"}`}
                onClick={() => act({ type: "bid", score })}
              >
                {score === 0 ? "不叫" : `叫 ${score} 分`}
              </button>
            ))}

            {game.phase === "doubling" && humanTurn && !dealing && !restorePrompt && (
              <>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => act({ type: "double", doubled: false })}
                >
                  不加倍
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => act({ type: "double", doubled: true })}
                >
                  加倍
                </button>
              </>
            )}

            {game.phase === "playing" && humanTurn && !dealing && !restorePrompt && !playFlight && (
              <>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleHint}
                  disabled={hints.length === 0}
                >
                  提示
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => act({ type: "pass" })}
                  disabled={game.lastPlay === null}
                >
                  不出
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => act({ type: "play", cards: selected })}
                  disabled={!canPlaySelected}
                >
                  出牌
                </button>
              </>
            )}
            </div>
          </div>
        </section>
      </main>

      {dealAnimationKey && <DealAnimation key={dealAnimationKey} />}

      {playFlight && (
        <PlayAnimation
          key={playFlight.id}
          flight={playFlight}
          onDone={() => setPlayFlight((current) => (current?.id === playFlight.id ? null : current))}
        />
      )}

      {playEffect && <SpecialEffect key={playEffect.id} effect={playEffect} />}

      {game.phase === "finished" && game.settlement && !playFlight && (
        <ResultOverlay
          game={game}
          session={session}
          human={HUMAN}
          names={playerNames}
          onNextRound={handleNextRound}
          onRestart={handleRestartSession}
        />
      )}

      {showVictory && (
        <WinFireworksEffect
          active={showVictory}
          playKey={`${deckKey}:${game.history.length}:victory`}
          scale={0.9}
          zIndex={40}
        />
      )}

      {restorePrompt && (
        <RestorePrompt
          game={game}
          session={session}
          names={playerNames}
          onContinue={handleContinueSaved}
          onRestart={handleRestartSaved}
        />
      )}
    </div>
  );
}
