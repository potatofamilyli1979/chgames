import { countRanks } from "../core/cards";
import type { Action, BidScore, PlayerView } from "../core/engine";
import { generatePlays, type PlayOption } from "../core/generate";
import {
  countCardsAbove,
  estimateTurns,
  handStrength,
  highCardPenalty,
  unseenCounts,
} from "./heuristic";

const BOMB_COST = 30;
const ROCKET_COST = 60;
const HIGH_SINGLE_THREAT_COST = 80;

/** 叫分决策。只用自己手里的 17 张牌。 */
export function chooseBid(view: PlayerView): Action {
  const strength = handStrength(view.hand);
  const wanted: BidScore = strength >= 15 ? 3 : strength >= 10 ? 2 : strength >= 5 ? 1 : 0;
  // 不能叫得比当前最高分低或相等；太弱就放弃
  if (wanted === 0 || wanted <= view.highestBid) {
    return { type: "bid", score: 0 };
  }
  return { type: "bid", score: wanted };
}

function roleOf(view: PlayerView): "landlord" | "farmer" {
  return view.landlord === view.player ? "landlord" : "farmer";
}

function teammateOf(view: PlayerView): number | null {
  if (roleOf(view) === "landlord") return null;
  for (let player = 0; player < 3; player++) {
    if (player !== view.player && player !== view.landlord) return player;
  }
  return null;
}

/** 对手里最少的那家还剩几张牌。农民只把地主当对手，地主把两个农民都当对手。 */
function opponentMinCards(view: PlayerView): number {
  if (roleOf(view) === "landlord") {
    let min = Number.POSITIVE_INFINITY;
    for (let player = 0; player < 3; player++) {
      if (player !== view.landlord) min = Math.min(min, view.handCounts[player]!);
    }
    return min;
  }
  return view.handCounts[view.landlord!]!;
}

function priceOf(
  option: PlayOption,
  view: PlayerView,
  handCounts: readonly number[],
  unseen: readonly number[],
): number {
  const used = countRanks(option.cards);
  const remaining = handCounts.map((count, rank) => count - (used[rank] ?? 0));
  let cost = estimateTurns(remaining) * 10;
  cost += option.pattern.mainRank;
  cost += highCardPenalty(option.cards);
  if (option.pattern.type === "bomb") cost += BOMB_COST;
  if (option.pattern.type === "rocket") cost += ROCKET_COST;

  // 对手只剩一张时，不要随手送一张能被压过的单牌
  if (opponentMinCards(view) <= 1 && option.pattern.type === "single") {
    if (countCardsAbove(unseen, option.pattern.mainRank) > 0) {
      cost += HIGH_SINGLE_THREAT_COST;
    }
  }
  return cost;
}

function passCost(view: PlayerView): number {
  const remaining = opponentMinCards(view);
  if (remaining <= 1) return 1000;
  if (remaining === 2) return 45;
  if (remaining === 3) return 15;
  if (remaining === 4) return 8;
  return 4;
}

function cheapest(
  options: readonly PlayOption[],
  view: PlayerView,
  handCounts: readonly number[],
  unseen: readonly number[],
): PlayOption {
  let best = options[0]!;
  let bestPrice = priceOf(best, view, handCounts, unseen);
  for (const option of options.slice(1)) {
    const price = priceOf(option, view, handCounts, unseen);
    if (price < bestPrice) {
      best = option;
      bestPrice = price;
    }
  }
  return best;
}

/** 出牌决策。view 只包含当前玩家可见的信息，机器人和人类使用同一套合法性约束。 */
export function choosePlay(view: PlayerView): Action {
  const previous = view.lastPlay?.pattern ?? null;
  const options = generatePlays(view.hand, previous);
  const unseen = unseenCounts(view);
  const handCounts = countRanks(view.hand);

  // 能一手走完就直接走完
  const finishing = options.filter((option) => option.cards.length === view.hand.length);
  if (finishing.length > 0) {
    return { type: "play", cards: cheapest(finishing, view, handCounts, unseen).cards };
  }

  // 首出不能不出
  if (previous === null) {
    if (options.length === 0) throw new Error("首出时没有任何合法牌型");
    return { type: "play", cards: cheapest(options, view, handCounts, unseen).cards };
  }

  // 不抢队友的牌（除非自己能直接走完，上面已经处理）
  const lastPlayer = view.lastPlay!.player;
  if (teammateOf(view) === lastPlayer) {
    return { type: "pass" };
  }

  if (options.length === 0) return { type: "pass" };

  const baseline = estimateTurns(handCounts) * 10 + passCost(view);
  let best = cheapest(options, view, handCounts, unseen);

  // 对手只剩一张牌、而上家正是这个对手时，跟单牌要尽量出高牌去顶，
  // 而不是按常规出最小能压过的牌。这个局面下让对手拿回牌权基本等于输。
  if (
    opponentMinCards(view) <= 1 &&
    previous.type === "single" &&
    best.pattern.type === "single"
  ) {
    const singles = options.filter((option) => option.pattern.type === "single");
    best = singles.reduce((a, b) => (b.pattern.mainRank > a.pattern.mainRank ? b : a));
    return { type: "play", cards: best.cards };
  }

  // 压牌会花掉牌或拆牌，只有确实比「不出」更好才出
  if (priceOf(best, view, handCounts, unseen) < baseline) {
    return { type: "play", cards: best.cards };
  }
  return { type: "pass" };
}

/** 20 张地主手牌的加倍决策。强牌（炸弹、王炸或高张多）才加倍。 */
export function chooseDouble(view: PlayerView): Action {
  const counts = countRanks(view.hand);
  const bombs = counts.slice(0, 13).filter((count) => count >= 4).length;
  const rocket = counts[13]! > 0 && counts[14]! > 0;
  const strong = handStrength(view.hand) >= 18 || bombs > 0 || rocket;
  return { type: "double", doubled: strong };
}

export function chooseBotAction(view: PlayerView): Action {
  if (view.phase === "bidding") return chooseBid(view);
  if (view.phase === "doubling") return chooseDouble(view);
  if (view.phase === "playing") return choosePlay(view);
  throw new Error("对局已结束，机器人不应行动");
}
