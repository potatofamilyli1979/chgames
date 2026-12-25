import {
  countRanks,
  RANK_2,
  RANK_BIG_JOKER,
  RANK_SMALL_JOKER,
} from "../core/cards";
import type { Action, BidScore, PlayerView } from "../core/engine";
import { generatePlays } from "../core/generate";
import { buildContext } from "./context";
import {
  evaluateCandidate,
  type Candidate,
  type EvaluatedCandidate,
} from "./evaluation";
import { HandPlanSolver } from "./handPlan";
import { handStrength } from "./heuristic";
import { countHigherCards } from "./memory";
import {
  emergencyTeammateOvertake,
  shouldYieldToTeammate,
  teammateOvertakeWorthwhile,
} from "./strategy";
import { searchCandidates, shouldSearchEndgame } from "./search";
import { searchEndgameMinimax, type EndgameSearchOptions } from "./endgame";

/** 叫分决策。只用自己手里的 17 张牌。 */
export function chooseBid(view: PlayerView): Action {
  const strength = handStrength(view.hand);
  const wanted: BidScore = strength >= 15 ? 3 : strength >= 10 ? 2 : strength >= 5 ? 1 : 0;
  if (wanted === 0 || wanted <= view.highestBid) {
    return { type: "bid", score: 0 };
  }
  return { type: "bid", score: wanted };
}

function actionOf(candidate: EvaluatedCandidate): Action {
  if (candidate.pass || !candidate.option) return { type: "pass" };
  return { type: "play", cards: candidate.option.cards };
}

type Rng = () => number;

export interface PlayOptions {
  rng?: Rng;
  search?: boolean;
  /** 残局搜索方式；默认保持原来的 rollout。 */
  endgameSolver?: "rollout" | "minimax";
  /** Min-Max 原型的采样、候选和时间预算。 */
  minimax?: EndgameSearchOptions;
  /** 注入时间源；用于让搜索/残局预算的降级路径可复现。 */
  now?: () => number;
}

/**
 * 从候选中选最高分；同分或非常接近时加入极小随机扰动，
 * 避免同一局型每次都机械地做同一个选择。硬规则过滤在调用前完成。
 */
function pickBest(candidates: readonly EvaluatedCandidate[], rng: Rng): EvaluatedCandidate {
  let best = candidates[0]!;
  let bestScore = best.baseScore + rng() * 0.02;
  for (let i = 1; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    const score = candidate.baseScore + rng() * 0.02;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

function restrict<T>(items: readonly T[], predicate: (item: T) => boolean): readonly T[] {
  const filtered = items.filter(predicate);
  return filtered.length > 0 ? filtered : items;
}

const SEARCH_WEIGHT = 60;

// 残局搜索的 rollout 预算：关键残局用完整预算，广域最后阶段用轻量预算。
const CRITICAL_ROLLOUT_OPTIONS = {
  rollouts: 50,
  maxCandidates: 2,
  timeLimitMs: 250,
  nodeBudget: 5000,
} as const;
const BROAD_ROLLOUT_OPTIONS = {
  rollouts: 30,
  maxCandidates: 2,
  timeLimitMs: 120,
  nodeBudget: 2500,
} as const;

/** 出牌决策。PlayerView 只包含公开信息，机器人不读取任何隐藏手牌。 */
export function choosePlay(view: PlayerView, options: PlayOptions = {}): Action {
  const previous = view.lastPlay?.pattern ?? null;
  const plays = generatePlays(view.hand, previous);
  const solver = new HandPlanSolver();
  solver.prime(countRanks(view.hand));
  const context = buildContext(view, solver);
  const rng = options.rng ?? Math.random;

  const candidates: Candidate[] = plays.map((option) => ({ option, pass: false }));
  if (previous !== null) candidates.push({ option: null, pass: true });
  if (candidates.length === 0) {
    if (previous !== null) return { type: "pass" };
    throw new Error("首出时没有任何合法牌型");
  }

  // 每个合法动作（包括 Pass）先全部计算特征与基础分。
  const evaluated = candidates.map((candidate) =>
    evaluateCandidate(context, candidate.option, candidate.pass),
  );

  // 能一手走完永远最高优先级。
  const finishing = evaluated.filter((candidate) => candidate.finish);
  if (finishing.length > 0) return actionOf(pickBest(finishing, rng));

  const opponentsNearlyOut = context.opponents.every(
    (player) => view.handCounts[player]! <= 3,
  );
  const hasRocket =
    context.beforeCounts[RANK_SMALL_JOKER]! > 0 &&
    context.beforeCounts[RANK_BIG_JOKER]! > 0;
  const safeControlSingles =
    previous?.type === "single"
      ? plays.filter((option) => {
          if (option.pattern.type !== "single") return false;
          const rank = option.pattern.mainRank;
          if (context.beforeCounts[rank]! >= 4) return false;
          if (hasRocket && (rank === RANK_SMALL_JOKER || rank === RANK_BIG_JOKER)) return false;
          return countHigherCards(context.memory.outstanding, rank) === 0;
        })
      : [];
  const lowestSafeControlSingle =
    safeControlSingles.length > 0
      ? safeControlSingles.reduce((best, option) =>
          option.pattern.mainRank < best.pattern.mainRank ? option : best,
        )
      : null;

  // 最后阶段拿到牌权后，优先把“当前最大”的牌打出去，留下最后一手。
  // 例如 3、2、2 面对对手 5、5、2：先出对 2，再出 3；不能先出 3 把牌权送回去。
  // 对手 <=3 张时不可能有炸弹，所以只看外面是否还有更高牌；炸弹/王炸本身不拆。
  if (previous === null && opponentsNearlyOut) {
    let topRank = -1;
    for (let rank = context.beforeCounts.length - 1; rank >= 0; rank--) {
      if (context.beforeCounts[rank]! > 0) {
        topRank = rank;
        break;
      }
    }
    const topCount = topRank >= 0 ? context.beforeCounts[topRank]! : 0;
    const canSplitTop =
      topRank >= 0 &&
      topCount < 4 &&
      !(hasRocket && (topRank === RANK_SMALL_JOKER || topRank === RANK_BIG_JOKER)) &&
      countHigherCards(context.memory.outstanding, topRank) === 0;
    if (canSplitTop) {
      const topLeads = evaluated.filter(
        (candidate) =>
          !candidate.pass &&
          candidate.option !== null &&
          ["single", "pair", "triple"].includes(candidate.option.pattern.type) &&
          candidate.option.pattern.mainRank === topRank &&
          candidate.afterTurns <= 1,
      );
      if (topLeads.length > 0) {
        const chosen = topLeads.reduce((best, candidate) =>
          candidate.baseScore > best.baseScore ? candidate : best,
        );
        return actionOf(chosen);
      }
    }
  }

  // 队友只剩一张时，自己拿到牌权就派最小单牌让队友走。
  // 不为了保留对子/顺子/三带而先出组合；如果下一手是只剩一张的地主，
  // 则不能送单（会直接让地主走完）。队友在下一家或地主还有牌时都优先送。
  if (
    previous === null &&
    context.role === "farmer" &&
    context.teammateCount === 1 &&
    !(context.nextPlayer === context.landlord && view.handCounts[context.landlord] === 1)
  ) {
    const singles = plays.filter((option) => option.pattern.type === "single");
    if (singles.length > 0) {
      const lowest = singles.reduce((best, option) =>
        option.pattern.mainRank < best.pattern.mainRank ? option : best,
      );
      return { type: "play", cards: lowest.cards };
    }
  }

  // 农民默认不压队友：队友 1~2 张、自己在地主下家、或队友出的不是小牌时让牌。
  // 但“地主上家”的农民面对队友的小牌、且队友还没进入残局时，可以按评分顶住，
  // 防止下位地主顺手接走小牌。
  if (previous !== null && context.memory.lastPlayer === context.teammate) {
    const overtake = emergencyTeammateOvertake(context, plays);
    if (overtake) return { type: "play", cards: overtake.cards };

    // 最后阶段地主快出完、下一手就是地主时，队友的小单不能直接放给地主。
    // 如果自己手里有外面已经无更大牌的安全单牌，就直接接管：例如下家出 7、
    // 地主只剩 J、2，且王都已经出去时，上家农民必须用 2 占住牌权。
    if (
      previous.type === "single" &&
      context.farmerPosition === "before-landlord" &&
      opponentsNearlyOut &&
      view.handCounts[context.landlord]! >= 2 &&
      lowestSafeControlSingle
    ) {
      return { type: "play", cards: lowestSafeControlSingle.cards };
    }

    if (shouldYieldToTeammate(context)) return { type: "pass" };
  }

  // 对手报单时跟单牌，必须用自己最高的单牌去顶，不能为省牌而放过。
  if (
    previous !== null &&
    previous.type === "single" &&
    context.opponents.some((player) => view.handCounts[player] === 1)
  ) {
    const singles = plays.filter((option) => option.pattern.type === "single");
    if (singles.length > 0) {
      const highest = singles.reduce((best, option) =>
        option.pattern.mainRank > best.pattern.mainRank ? option : best,
      );
      if (
        context.memory.lastPlayer === context.teammate &&
        !teammateOvertakeWorthwhile(context, highest, previous.mainRank)
      ) {
        return { type: "pass" };
      }
      return { type: "play", cards: highest.cards };
    }
  }

  // 最后阶段争牌权优先于保留牌型：对手都快出完时，如果上一手是对手的
  // 单牌，而自己手里有一张外面已经没有更大牌的单牌（且对手剩余 ≤3 张，
  // 不可能藏炸弹），就直接用其中最小的一张抢回牌权。三张/三带/对子/
  // 飞机都可以拆，但炸弹和王炸不拆。2 和大小王都出完时，三个 A 同理。
  if (
    previous !== null &&
    previous.type === "single" &&
    context.memory.lastPlayer !== null &&
    context.opponents.includes(context.memory.lastPlayer) &&
    opponentsNearlyOut
  ) {
    if (lowestSafeControlSingle) {
      return { type: "play", cards: lowestSafeControlSingle.cards };
    }
  }

  // 对手只剩 6 张以内并连续出小单时，不能再为了保住 AAA/22 等组合一直 Pass。
  // 上一手是对手单牌时，允许拆掉非炸弹的三张/对子/连牌，用能压住的最小单牌抢回牌权；
  // 即使外面的王可能压住 2/A，也要先争一次。炸弹和王炸仍然不拆。
  if (
    previous !== null &&
    previous.type === "single" &&
    context.memory.lastPlayer !== null &&
    context.opponents.includes(context.memory.lastPlayer) &&
    context.minOpponentCount <= 6
  ) {
    const controlSingles = plays.filter((option) => {
      if (option.pattern.type !== "single") return false;
      const rank = option.pattern.mainRank;
      if (context.beforeCounts[rank]! >= 4) return false;
      if (hasRocket && (rank === RANK_SMALL_JOKER || rank === RANK_BIG_JOKER)) return false;
      return true;
    });
    if (controlSingles.length > 0) {
      const lowest = controlSingles.reduce((best, option) =>
        option.pattern.mainRank < best.pattern.mainRank ? option : best,
      );
      return { type: "play", cards: lowest.cards };
    }
  }

  let pool: readonly EvaluatedCandidate[] = evaluated;

  // 三家都还有较多牌时，2/王是战略控制牌。跟单牌时如果手里有更小、
  // 且不必拆炸弹/王炸的单牌，就不要用 2/王去“顺”小牌。农民面对地主
  // 的小单牌时，即使要拆三张/对子/飞机，也要用安全单牌顶住，不能直接
  // Pass；下家先顺小牌，上家用 A/K 等略大的牌顶。地主报单的最高单牌
  // 封堵在上方已提前返回。
  if (
    previous !== null &&
    previous.type === "single" &&
    context.endgameLevel === 0 &&
    context.view.hand.length > 5
  ) {
    const lowerSingles = evaluated.filter(
      (candidate) =>
        candidate.option?.pattern.type === "single" &&
        candidate.option.pattern.mainRank < RANK_2 &&
        candidate.features.splitPenalty < 1,
    );
    if (lowerSingles.length > 0) {
      if (
        context.role === "farmer" &&
        context.memory.lastPlayer === context.landlord
      ) {
        // 农民用安全单牌顶住：下家顺小牌出门，上家也承担封堵责任；
        // 都不为了保三张/对子/飞机选择 Pass，也不动用 2/王。
        pool = lowerSingles;
      } else {
        pool = pool.filter(
          (candidate) =>
            candidate.option?.pattern.type !== "single" ||
            candidate.option.pattern.mainRank < RANK_2,
        );
      }
    }
  }

  // 首出时手里还有安全小牌，就不要先把 2/王领出去；它们要留给后续收回牌权。
  // 例如地主 4、7、2、2 对剩两张的农民，应先出 4 或 7，而不是对2。
  // 对手只剩一张时例外，避免直接把最后一张送走。
  if (previous === null && context.minOpponentCount >= 2) {
    const safeLowLeads = evaluated.filter(
      (candidate) =>
        candidate.option !== null &&
        !candidate.usesBomb &&
        candidate.option.pattern.mainRank < RANK_2 &&
        candidate.features.splitPenalty < 1,
    );
    if (safeLowLeads.length > 0) {
      pool = pool.filter(
        (candidate) =>
          candidate.option === null ||
          candidate.usesBomb ||
          candidate.option.pattern.mainRank < RANK_2,
      );
    }
  }

  // 炸弹、四条只在能走完、阻止对手报单、夺权后一手走完或对手炸后顶住时使用。
  pool = restrict(
    pool,
    (candidate) => !candidate.usesBomb || candidate.bombJustified,
  );

  if (previous === null) {
    // 队友只剩一张且就在下家，优先送单，让他有机会直接走完。
    if (
      context.role === "farmer" &&
      context.teammateNext &&
      context.teammateCount === 1
    ) {
      pool = restrict(
        pool,
        (candidate) => candidate.option?.pattern.type === "single",
      );
    } else if (
      context.role === "farmer" &&
      context.teammateNext &&
      context.teammateCount === 2
    ) {
      const pairProb = context.teammatePairProbability;
      if (pairProb >= 0.6) {
        pool = restrict(pool, (candidate) => candidate.option?.pattern.type === "pair");
      }
    }

    // 对手只剩一张且下一手不是队友：首出尽量不用单牌送他走。
    const teammateFeedActive =
      context.role === "farmer" &&
      context.teammateNext &&
      context.teammateCount === 1;
    if (
      !teammateFeedActive &&
      context.opponents.some((player) => view.handCounts[player] === 1)
    ) {
      const nonSingles = pool.filter(
        (candidate) => candidate.option?.pattern.type !== "single",
      );
      if (nonSingles.length > 0) {
        // 对方报单时优先出组合，但组合之间先出小的，把大对/2 留作后手控制；
        // 例如手里有对 4、对 Q、对 2，应先出对 4。炸弹单独保留，不强行当普通组合。
        const ordinary = nonSingles.filter((candidate) => !candidate.usesBomb);
        if (ordinary.length > 0) {
          const lowestRank = Math.min(
            ...ordinary.map((candidate) => candidate.option!.pattern.mainRank),
          );
          pool = ordinary.filter(
            (candidate) => candidate.option!.pattern.mainRank === lowestRank,
          );
        } else {
          pool = nonSingles;
        }
      } else {
        // 手里只剩单牌时，必须出最大的单牌；地主只有一张，不能把 5 这类
        // 小单牌交出去让他顺手走完。即使队友也只剩一张，只要队友在
        // 地主后面，地主仍然先行动，所以不能套用“给队友送小牌”的逻辑。
        const singles = pool.filter(
          (candidate) => candidate.option?.pattern.type === "single",
        );
        if (singles.length > 0) {
          const highestRank = Math.max(
            ...singles.map((candidate) => candidate.option!.pattern.mainRank),
          );
          pool = singles.filter(
            (candidate) => candidate.option!.pattern.mainRank === highestRank,
          );
        }
      }
    }
  }

  // 可选的确定化 Min-Max 原型：全桌剩余 <= 15 张时启用，默认关闭。
  // 广域最后阶段使用轻量 rollout；MinMax 保持较小的触发范围，避免采样搜索成本。
  // 仅在现有规则/评分筛选出的候选池里搜索，不绕过硬规则。
  const totalRemaining = view.handCounts.reduce((sum, count) => sum + count, 0);
  const endgameSearch = shouldSearchEndgame(view.handCounts);
  if (
    options.search !== false &&
    options.endgameSolver === "minimax" &&
    totalRemaining <= 15 &&
    pool.length > 1
  ) {
    const results = searchEndgameMinimax(context, pool, {
      ...options.minimax,
      rng: options.minimax?.rng ?? rng,
      now: options.minimax?.now ?? options.now,
    });
    if (results.length > 0 && results.some((result) => result.samples > 0)) {
      let best = results[0]!;
      for (let index = 1; index < results.length; index++) {
        const result = results[index]!;
        if (
          result.value > best.value + 1e-9 ||
          (Math.abs(result.value - best.value) <= 1e-9 &&
            result.candidate.baseScore > best.candidate.baseScore)
        ) {
          best = result;
        }
      }
      return actionOf(best.candidate);
    }
  }

  // 轻量 rollout：任意一家剩 <=6 张或全桌剩 <=10 张时搜索。
  // 关键残局（对手/队友只剩 1 张，或 2 张且前两名接近）用完整预算；
  // 其余最后阶段用更小的 rollouts/节点/时间预算，避免桌面端主线程长时间阻塞。
  const sorted = [...pool].sort((a, b) => b.baseScore - a.baseScore);
  const margin = sorted[0]!.baseScore - (sorted[1]?.baseScore ?? Number.NEGATIVE_INFINITY);
  const criticalSearch =
    context.endgameLevel === 2 || (context.endgameLevel === 1 && margin <= 4);
  if (options.search !== false && endgameSearch && pool.length > 1) {
    const results = searchCandidates(context, pool, {
      rng,
      now: options.now,
      ...(criticalSearch ? CRITICAL_ROLLOUT_OPTIONS : BROAD_ROLLOUT_OPTIONS),
    });
    if (results.length > 0) {
      let best = results[0]!;
      let bestScore = best.candidate.baseScore + best.winRate * SEARCH_WEIGHT + rng() * 0.02;
      for (let i = 1; i < results.length; i++) {
        const result = results[i]!;
        const score = result.candidate.baseScore + result.winRate * SEARCH_WEIGHT + rng() * 0.02;
        if (score > bestScore) {
          best = result;
          bestScore = score;
        }
      }
      const chosenResult = best.candidate;
      if (chosenResult.pass || !chosenResult.option) return { type: "pass" };
      return { type: "play", cards: chosenResult.option.cards };
    }
  }

  const chosen = pickBest(pool, rng);
  if (chosen.pass || !chosen.option) return { type: "pass" };
  return { type: "play", cards: chosen.option.cards };
}

/** 20 张地主手牌的加倍决策。强牌（炸弹、王炸或高张多）才加倍。 */
export function chooseDouble(view: PlayerView): Action {
  const counts = countRanks(view.hand);
  const bombs = counts.slice(0, 13).filter((count) => count >= 4).length;
  const rocket = counts[13]! > 0 && counts[14]! > 0;
  const strong = handStrength(view.hand) >= 18 || bombs > 0 || rocket;
  return { type: "double", doubled: strong };
}

export function chooseBotAction(view: PlayerView, options: PlayOptions = {}): Action {
  if (view.phase === "bidding") return chooseBid(view);
  if (view.phase === "doubling") return chooseDouble(view);
  if (view.phase === "playing") return choosePlay(view, options);
  throw new Error("对局已结束，机器人不应行动");
}
