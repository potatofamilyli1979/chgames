import { countRanks, createDeck, RANK_BIG_JOKER, RANK_SMALL_JOKER, sortCards } from "../core/cards";
import type { Action, GameState, PlayerView } from "../core/engine";
import { applyAction, getObservation } from "../core/engine";
import { generatePlays, type PlayOption } from "../core/generate";
import type { TacticalContext } from "./context";
import type { EvaluatedCandidate } from "./evaluation";
import {
  countCardsAbove,
  estimateTurns,
  highCardPenalty,
  unseenCounts,
} from "./heuristic";
import type { CardMemory } from "./memory";
import { overtakeLeavesPlayable } from "./strategy";

/** 与主决策一致的农民接管规则，保证 rollout 内部不故意放过地主报单。 */
function nextPlayer(player: number): number {
  return (player + 1) % 3;
}

function roleOf(view: PlayerView): "landlord" | "farmer" {
  return view.landlord === view.player ? "landlord" : "farmer";
}

function teammateOf(view: PlayerView): number | null {
  if (view.landlord === null || roleOf(view) === "landlord") return null;
  for (let player = 0; player < 3; player++) {
    if (player !== view.player && player !== view.landlord) return player;
  }
  return null;
}

function opponentMinCards(view: PlayerView): number {
  if (view.landlord === null) return 0;
  if (roleOf(view) === "landlord") {
    let min = Number.POSITIVE_INFINITY;
    for (let player = 0; player < 3; player++) {
      if (player !== view.landlord) min = Math.min(min, view.handCounts[player]!);
    }
    return min;
  }
  return view.handCounts[view.landlord]!;
}

const BOMB_COST = 220;
const ROCKET_COST = 300;
const TEAMMATE_FEED_COST = -60;

/** rollout 用的快速策略：只做轻量贪心，不调用精确手数求解器。 */
function fastPriceOf(
  option: PlayOption,
  view: PlayerView,
  handCounts: readonly number[],
  unseen: readonly number[],
): number {
  const used = countRanks(option.cards);
  const remaining = handCounts.map((count, rank) => count - used[rank]!);
  let cost = estimateTurns(remaining) * 10;
  cost += option.pattern.mainRank;
  cost += highCardPenalty(option.cards);
  if (option.pattern.type === "bomb" || option.pattern.type === "four1" || option.pattern.type === "four2") {
    cost += BOMB_COST;
  }
  if (option.pattern.type === "rocket") cost += ROCKET_COST;
  if (opponentMinCards(view) <= 1 && option.pattern.type === "single") {
    if (countCardsAbove(unseen, option.pattern.mainRank) > 0) {
      cost += 80;
    }
    // 对手报单时，单牌需要尽量高。
    cost -= option.pattern.mainRank * 6;
  }
  if (
    roleOf(view) === "farmer" &&
    teammateOf(view) !== null &&
    nextPlayer(view.player) === teammateOf(view) &&
    view.handCounts[teammateOf(view)!] === 1 &&
    option.pattern.type === "single"
  ) {
    cost += TEAMMATE_FEED_COST - option.pattern.mainRank;
  }
  return cost;
}

function fastPassCost(view: PlayerView): number {
  const remaining = opponentMinCards(view);
  if (remaining <= 1) return 1000;
  if (remaining === 2) return 45;
  if (remaining === 3) return 15;
  if (remaining === 4) return 8;
  return 4;
}

function cheapestFast(
  options: readonly PlayOption[],
  view: PlayerView,
  handCounts: readonly number[],
  unseen: readonly number[],
): PlayOption {
  let best = options[0]!;
  let bestCost = fastPriceOf(best, view, handCounts, unseen);
  for (const option of options.slice(1)) {
    const cost = fastPriceOf(option, view, handCounts, unseen);
    if (cost < bestCost) {
      best = option;
      bestCost = cost;
    }
  }
  return best;
}

function lowTeammateLead(pattern: { type: string; mainRank: number }): boolean {
  if (
    pattern.type === "bomb" ||
    pattern.type === "rocket" ||
    pattern.type === "four1" ||
    pattern.type === "four2"
  ) {
    return false;
  }
  return pattern.mainRank <= 7;
}

function nonBombOption(option: PlayOption): boolean {
  return (
    option.pattern.type !== "bomb" &&
    option.pattern.type !== "rocket" &&
    option.pattern.type !== "four1" &&
    option.pattern.type !== "four2"
  );
}

/** rollout 内的快速出牌策略；只读 PlayerView。 */
export function fastChoosePlay(view: PlayerView): Action {
  const previous = view.lastPlay?.pattern ?? null;
  const options = generatePlays(view.hand, previous);
  const unseen = unseenCounts(view);
  const handCounts = countRanks(view.hand);

  const finishing = options.filter((option) => option.cards.length === view.hand.length);
  if (finishing.length > 0) {
    return { type: "play", cards: cheapestFast(finishing, view, handCounts, unseen).cards };
  }

  if (previous === null) {
    if (options.length === 0) throw new Error("首出时没有任何合法牌型");
    const teammate = teammateOf(view);
    if (
      roleOf(view) === "farmer" &&
      teammate !== null &&
      nextPlayer(view.player) === teammate &&
      view.handCounts[teammate] === 1
    ) {
      const singles = options.filter((option) => option.pattern.type === "single");
      if (singles.length > 0) {
        return { type: "play", cards: cheapestFast(singles, view, handCounts, unseen).cards };
      }
    }
    if (opponentMinCards(view) <= 1) {
      const safe = options.filter(
        (option) => option.pattern.type !== "single" && nonBombOption(option),
      );
      if (safe.length > 0) {
        return { type: "play", cards: cheapestFast(safe, view, handCounts, unseen).cards };
      }
      const singles = options.filter((option) => option.pattern.type === "single");
      if (singles.length > 0) {
        const highest = singles.reduce((a, b) =>
          b.pattern.mainRank > a.pattern.mainRank ? b : a,
        );
        return { type: "play", cards: highest.cards };
      }
    }
    return { type: "play", cards: cheapestFast(options, view, handCounts, unseen).cards };
  }

  const lastPlayer = view.lastPlay!.player;
  if (teammateOf(view) === lastPlayer) {
    const teammate = teammateOf(view)!;
    const landlord = view.landlord!;
    if (
      roleOf(view) === "farmer" &&
      nextPlayer(view.player) === landlord &&
      view.handCounts[landlord] === 1 &&
      previous.type === "single"
    ) {
      // 与主引擎的 teammateOvertakeWorthwhile 保持一致：接管后如果只剩
      // 比队友这手更小的多手牌，就不要硬拆队友牌权，直接 Pass。
      const singles = options.filter((option) => option.pattern.type === "single");
      if (singles.length > 0) {
        const viable = singles.filter((option) =>
          overtakeLeavesPlayable(view.hand, option, previous.mainRank),
        );
        if (viable.length > 0) {
          const highest = viable.reduce((a, b) =>
            b.pattern.mainRank > a.pattern.mainRank ? b : a,
          );
          return { type: "play", cards: highest.cards };
        }
        return { type: "pass" };
      }
    }

    const shouldYield =
      opponentMinCards(view) > 1 &&
      (view.handCounts[teammate]! <= 2 ||
        nextPlayer(view.player) !== landlord ||
        !lowTeammateLead(previous));
    if (shouldYield) return { type: "pass" };

    // 简化版顶牌：优先同牌型、Q~A 的中大牌；没有时退到小牌，不用 2/王硬顶。
    const blocking = options.filter(
      (option) =>
        option.pattern.type === previous.type &&
        option.pattern.mainRank < 12 &&
        nonBombOption(option),
    );
    if (blocking.length === 0) return { type: "pass" };
    const medium = blocking.filter(
      (option) => option.pattern.mainRank >= 9 && option.pattern.mainRank <= 11,
    );
    const moderate = blocking.filter(
      (option) => option.pattern.mainRank >= 7 && option.pattern.mainRank <= 11,
    );
    const pool = medium.length > 0 ? medium : moderate.length > 0 ? moderate : blocking;
    return { type: "play", cards: cheapestFast(pool, view, handCounts, unseen).cards };
  }

  if (options.length === 0) return { type: "pass" };

  // 跟对手报单的单牌时，快速策略也用最高单牌。
  if (previous.type === "single" && opponentMinCards(view) <= 1) {
    const singles = options.filter((option) => option.pattern.type === "single");
    if (singles.length > 0) {
      const highest = singles.reduce((a, b) => (b.pattern.mainRank > a.pattern.mainRank ? b : a));
      return { type: "play", cards: highest.cards };
    }
  }

  // 与主引擎对齐：所有对手 <=3 时优先安全单牌；任意对手 <=6 时，即使要拆
  // 三张/对子/连牌，也抢最小的合法单牌。这里同样不拆炸弹/王炸。
  if (previous.type === "single") {
    const hasRocket = handCounts[RANK_SMALL_JOKER]! > 0 && handCounts[RANK_BIG_JOKER]! > 0;
    const nonBombSingles = options.filter((option) => {
      if (option.pattern.type !== "single") return false;
      const rank = option.pattern.mainRank;
      if (handCounts[rank]! >= 4) return false;
      if (hasRocket && (rank === RANK_SMALL_JOKER || rank === RANK_BIG_JOKER)) return false;
      return true;
    });
    const opponents = roleOf(view) === "landlord"
      ? [0, 1, 2].filter((player) => player !== view.landlord)
      : [view.landlord!];
    const allOpponentsNear = opponents.every(
      (player) => view.handCounts[player]! <= 3,
    );
    if (allOpponentsNear) {
      const safeSingles = nonBombSingles.filter(
        (option) => countCardsAbove(unseen, option.pattern.mainRank) === 0,
      );
      if (safeSingles.length > 0) {
        const lowest = safeSingles.reduce((a, b) =>
          b.pattern.mainRank < a.pattern.mainRank ? b : a,
        );
        return { type: "play", cards: lowest.cards };
      }
    }
    if (opponentMinCards(view) <= 6 && nonBombSingles.length > 0) {
      const lowest = nonBombSingles.reduce((a, b) =>
        b.pattern.mainRank < a.pattern.mainRank ? b : a,
      );
      return { type: "play", cards: lowest.cards };
    }
  }

  const best = cheapestFast(options, view, handCounts, unseen);
  const baseline = estimateTurns(handCounts) * 10 + fastPassCost(view);
  if (fastPriceOf(best, view, handCounts, unseen) < baseline) {
    return { type: "play", cards: best.cards };
  }
  return { type: "pass" };
}

function shuffleInPlace<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
}

export interface SampledWorld {
  state: GameState;
  plantedKnownCards: number;
}

/**
 * 根据公共信息确定化一副可能的世界：
 * - 自己手牌固定；
 * - 公开底牌中确定的牌固定归地主；
 * - 其它未知牌在对手/队友之间无放回随机填充，且每家张数等于公开的 handCounts。
 */
export function sampleWorld(
  view: PlayerView,
  memory: CardMemory,
  rng: () => number,
): SampledWorld | null {
  if (view.landlord === null || view.phase !== "playing") return null;
  const owned = new Set(view.hand);
  const played = new Set<number>();
  for (const entry of view.history) {
    if (entry.kind === "play" && entry.cards) for (const card of entry.cards) played.add(card);
  }
  const pool: number[] = [];
  for (const card of createDeck()) {
    if (!owned.has(card) && !played.has(card)) pool.push(card);
  }
  const hands: [number[], number[], number[]] = [[], [], []];
  hands[view.player] = view.hand.slice();
  let plantedKnownCards = 0;
  for (let player = 0; player < 3; player++) {
    if (player === view.player) continue;
    for (const card of memory.knownCardsByPlayer[player] ?? []) {
      if (owned.has(card) || played.has(card)) return null;
      const index = pool.indexOf(card);
      if (index < 0) return null;
      pool.splice(index, 1);
      hands[player]!.push(card);
      plantedKnownCards++;
    }
    if (hands[player]!.length > view.handCounts[player]!) return null;
  }
  shuffleInPlace(pool, rng);
  for (let player = 0; player < 3; player++) {
    if (player === view.player) continue;
    let need = view.handCounts[player]! - hands[player]!.length;
    while (need > 0) {
      const card = pool.pop();
      if (card === undefined) return null;
      hands[player]!.push(card);
      need--;
    }
  }
  if (pool.length !== 0) return null;
  for (let player = 0; player < 3; player++) hands[player] = sortCards(hands[player]!);

  let bombCount = 0;
  let rocketCount = 0;
  for (const entry of view.history) {
    if (entry.kind !== "play" || !entry.pattern) continue;
    if (entry.pattern.type === "bomb") bombCount++;
    if (entry.pattern.type === "rocket") rocketCount++;
  }

  const state: GameState = {
    seed: 0,
    redeals: view.redeals,
    phase: "playing",
    hands,
    bottom: view.bottom.slice(),
    bidOrder: [...view.bidOrder] as [number, number, number],
    bidIndex: view.bidIndex,
    bids: view.bids.slice(),
    highestBid: view.highestBid,
    highestBidder: view.highestBidder,
    landlord: view.landlord,
    doubled: view.doubled,
    currentPlayer: view.currentPlayer,
    lastPlay: view.lastPlay
      ? {
          player: view.lastPlay.player,
          cards: view.lastPlay.cards.slice(),
          pattern: { ...view.lastPlay.pattern },
        }
      : null,
    passCount: view.passCount,
    playCounts: [...view.playCounts] as [number, number, number],
    bombCount,
    rocketCount,
    winner: null,
    settlement: null,
    history: view.history.map((entry) => ({
      ...entry,
      cards: entry.cards?.slice(),
    })),
  };
  return { state, plantedKnownCards };
}

function candidateAction(candidate: EvaluatedCandidate): Action {
  if (candidate.pass || !candidate.option) return { type: "pass" };
  return { type: "play", cards: candidate.option.cards };
}

interface RolloutBudget {
  nodes: number;
  nodeLimit: number;
  deadline: number;
  now: () => number;
}

function rolloutOutcome(
  state: GameState,
  rootPlayer: number,
  budget: RolloutBudget,
  maxSteps = 300,
): number | null {
  const rootTeam = rootPlayer === state.landlord ? "landlord" : "farmers";
  let current = state;
  let steps = 0;
  while (current.phase !== "finished") {
    if (budget.nodes >= budget.nodeLimit || budget.now() >= budget.deadline) return null;
    if (steps++ > maxSteps) return 0.5;
    budget.nodes++;
    const view = getObservation(current, current.currentPlayer);
    const action = fastChoosePlay(view);
    current = applyAction(current, action);
  }
  return current.winner === rootTeam ? 1 : 0;
}

/** 残局搜索触发阈值：任意一家剩余 <= 6 张，或全桌剩余 <= 10 张。 */
export const ENDGAME_SEARCH_MAX_HAND = 6;
export const ENDGAME_SEARCH_MAX_TOTAL = 10;

export function shouldSearchEndgame(handCounts: readonly number[]): boolean {
  return (
    handCounts.some((count) => count <= ENDGAME_SEARCH_MAX_HAND) ||
    handCounts.reduce((sum, count) => sum + count, 0) <= ENDGAME_SEARCH_MAX_TOTAL
  );
}

export interface SearchOptions {
  rng?: () => number;
  /** 注入时间源；默认 Date.now。测试可用它固定时间预算的降级路径。 */
  now?: () => number;
  /** 总 rollout 次数，预算会在候选之间分配。 */
  rollouts?: number;
  /** 参与搜索的前几名候选。 */
  maxCandidates?: number;
  /** 整次搜索的时间预算（毫秒）；默认不限制。 */
  timeLimitMs?: number;
  /** 整次搜索的 rollout 决策节点预算；默认不限制。 */
  nodeBudget?: number;
}

export interface SearchResult {
  candidate: EvaluatedCandidate;
  winRate: number;
  rollouts: number;
}

/**
 * 将隐藏牌按公共信息确定化后，对前几名候选做完整 rollout。
 * 搜索候选之外的候选不参与搜索；结果由调用方与基础分合成。
 */
export function searchCandidates(
  context: TacticalContext,
  pool: readonly EvaluatedCandidate[],
  options: SearchOptions = {},
): SearchResult[] {
  const rng = options.rng ?? Math.random;
  const now = options.now ?? Date.now;
  const top = [...pool].sort((a, b) => b.baseScore - a.baseScore).slice(0, options.maxCandidates ?? 2);
  if (top.length <= 1) return top.map((candidate) => ({ candidate, winRate: 0.5, rollouts: 0 }));
  const total = options.rollouts ?? 50;
  const samplesPerCandidate = Math.max(1, Math.floor(total / top.length));
  const budget: RolloutBudget = {
    nodes: 0,
    nodeLimit: options.nodeBudget ?? Number.POSITIVE_INFINITY,
    deadline:
      options.timeLimitMs === undefined
        ? Number.POSITIVE_INFINITY
        : now() + Math.max(0, options.timeLimitMs),
    now,
  };
  const samples: GameState[] = [];
  let attempts = 0;
  while (
    samples.length < samplesPerCandidate &&
    attempts++ < samplesPerCandidate * 20 &&
    now() < budget.deadline
  ) {
    const sampled = sampleWorld(context.view, context.memory, rng);
    if (sampled) samples.push(sampled.state);
  }
  if (samples.length === 0) {
    return top.map((candidate) => ({ candidate, winRate: 0.5, rollouts: 0 }));
  }

  // 以采样世界为外层循环，让每个世界对所有候选都得到相近的 rollout 机会。
  const actions = top.map((candidate) => candidateAction(candidate));
  const wins = new Array<number>(top.length).fill(0);
  const completed = new Array<number>(top.length).fill(0);
  let stopped = false;
  for (let sampleIndex = 0; sampleIndex < samples.length && !stopped; sampleIndex++) {
    for (let candidateIndex = 0; candidateIndex < top.length; candidateIndex++) {
      if (now() >= budget.deadline || budget.nodes >= budget.nodeLimit) {
        stopped = true;
        break;
      }
      try {
        const after = applyAction(samples[sampleIndex]!, actions[candidateIndex]!);
        const outcome = rolloutOutcome(after, context.view.player, budget);
        if (outcome === null) {
          stopped = true;
          break;
        }
        wins[candidateIndex]! += outcome;
        completed[candidateIndex]! += 1;
      } catch {
        // 采样世界必须与公开局面一致；若出现异常就不把这一次算作胜利。
      }
    }
  }

  return top.map((candidate, index) => {
    const rollouts = completed[index]!;
    return {
      candidate,
      winRate: rollouts > 0 ? wins[index]! / rollouts : 0.5,
      rollouts,
    };
  });
}
