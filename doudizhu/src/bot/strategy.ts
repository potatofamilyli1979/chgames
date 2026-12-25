import { RANK_2, rankOf } from "../core/cards";
import { generatePlays, type PlayOption } from "../core/generate";
import type { TacticalContext } from "./context";
import { nextPlayer } from "./context";

/** 对“对手快走完”的紧张程度，0..1。 */
export function opponentThreat(context: TacticalContext): number {
  const remaining = context.minOpponentCount;
  if (remaining <= 1) return 1;
  if (remaining === 2) return 0.8;
  if (remaining === 3) return 0.55;
  if (remaining <= 5) return 0.3;
  if (remaining <= 7) return 0.15;
  return 0;
}

const LOW_TEAMMATE_LEAD_MAX_RANK = 7; // 10 及以下算“小牌”；Q/K/A 是中大牌
const MEDIUM_BLOCK_MIN_RANK = 9; // Q
const GOOD_BLOCK_MIN_RANK = 7; // 10

/** 队友刚刚出的牌是不是适合让下家顶的小牌。 */
export function teammateLeadIsLow(context: TacticalContext): boolean {
  const last = context.memory.lastPlay;
  if (!last) return false;
  const type = last.pattern.type;
  if (type === "bomb" || type === "rocket" || type === "four1" || type === "four2") return false;
  return last.pattern.mainRank <= LOW_TEAMMATE_LEAD_MAX_RANK;
}

/**
 * 农民下家是否应该直接让牌：
 * - 队友只剩 1~2 张，马上可能走完；
 * - 自己在地主下家，地主已经对队友的牌表示过不要；
 * - 队友出的不是小牌，没有“让地主顺小牌”的明显危险。
 */
export function shouldYieldToTeammate(context: TacticalContext): boolean {
  if (context.role !== "farmer" || context.teammate === null) return false;
  const last = context.memory.lastPlay;
  if (!last || last.player !== context.teammate) return false;
  // 地主报单时，农民上家必须优先封堵，不能因为队友也快走完而让过牌权；
  // 否则地主下一次行动就可能直接出完最后一张牌。
  if (context.minOpponentCount <= 1) return false;
  if ((context.teammateCount ?? 0) <= 2) return true;
  if (context.farmerPosition !== "before-landlord") return true;
  return !teammateLeadIsLow(context);
}

/** 顶队友小牌的收益：鼓励中等偏大的牌，不鼓励随手用 2/王去顶。 */
function teammateBlockValue(option: PlayOption, context: TacticalContext): number {
  const last = context.memory.lastPlay;
  if (!last || option.pattern.type !== last.pattern.type) return 0;
  const type = option.pattern.type;
  if (type === "bomb" || type === "rocket" || type === "four1" || type === "four2") return 0;
  const rank = option.pattern.mainRank;
  if (rank >= RANK_2) return -0.2;
  if (rank >= MEDIUM_BLOCK_MIN_RANK) return 1;
  if (rank >= GOOD_BLOCK_MIN_RANK) return 0.8;
  return 0.6;
}

/** 农民出牌时，对队友的配合收益；地主恒为 0。 */
export function teammateBenefit(
  context: TacticalContext,
  option: PlayOption | null,
  pass: boolean,
): number {
  if (context.role !== "farmer" || context.teammate === null) return 0;
  const teammateCount = context.teammateCount ?? 0;

  if (pass) {
    if (context.memory.lastPlayer === context.teammate) return 1;
    // 自己在“地主下家”位置时，让队友先处理地主的小牌，是一种轻微配合。
    if (
      context.farmerPosition === "after-landlord" &&
      context.teammateNext &&
      context.memory.lastPlayer === context.landlord &&
      teammateCount <= 2
    ) {
      return teammateCount === 1 ? 0.25 : 0.15;
    }
    return 0;
  }

  if (!option) return 0;
  if (context.memory.lastPlayer === context.teammate) {
    if (
      context.farmerPosition === "before-landlord" &&
      teammateCount > 2 &&
      teammateLeadIsLow(context)
    ) {
      return teammateBlockValue(option, context);
    }
    return 0;
  }
  // 队友不是下一家时，地主会先于队友行动，单牌/对子送牌容易被地主截走；
  // 此时农民应优先顶地主，而不是给队友“喂牌”。
  if (!context.teammateNext) return 0;
  const type = option.pattern.type;

  if (teammateCount === 1) {
    if (type !== "single") return 0;
    // 给只剩一张的队友送单：牌越小，队友越可能接得上。
    const lowCardBonus = 0.15 * (1 - option.pattern.mainRank / 14);
    return 0.65 + lowCardBonus;
  }

  if (teammateCount === 2) {
    const pairLikeliness = context.teammatePairProbability;
    if (type === "pair") return 0.25 + 0.55 * pairLikeliness;
    if (type === "single") return 0.15 + 0.45 * (1 - pairLikeliness);
    return 0;
  }

  return 0;
}

/** 对对手的压制收益；Pass 通常代表放弃压制，因此取负值。 */
export function suppression(
  context: TacticalContext,
  option: PlayOption | null,
  leadScore: number,
  pass: boolean,
): number {
  const threat = opponentThreat(context);
  if (pass) return -threat * (context.role === "landlord" ? 1.15 : 0.85);
  if (!option) return 0;
  return threat * (0.25 + 0.75 * leadScore);
}

/**
 * 送牌 / 放跑对手的风险。
 * 特别处理对手剩 1 张时的单牌，以及对手剩 2 张时按对子概率判断
 * “送小单 / 小对”的风险。
 */
export function feedRisk(
  context: TacticalContext,
  option: PlayOption | null,
  leadScore: number,
  pass: boolean,
): number {
  if (pass || !option) return 0;
  const remaining = context.minOpponentCount;
  const threat = opponentThreat(context);
  const type = option.pattern.type;
  if (remaining <= 1) {
    return type === "single" ? Math.min(1, 0.25 + 0.75 * (1 - leadScore)) : 0;
  }
  if (remaining === 2) {
    const pairProb = context.minOpponentPairProbability;
    const shapeRisk =
      type === "pair"
        ? 0.25 + 0.55 * pairProb
        : type === "single"
          ? 0.25 + 0.55 * (1 - pairProb)
          : 0;
    return Math.min(1, shapeRisk * threat * (1 - 0.5 * leadScore));
  }
  if (remaining === 3) {
    return type === "single" || type === "pair"
      ? 0.25 * threat * (1 - leadScore)
      : 0;
  }
  return 0;
}

/**
 * 地主 Pass 通常意味着放弃压制；地主上家（座位在地主之前）的农民
 * 在对手出牌后 Pass 也会让地主更容易继续领跑。
 */
export function passRolePenalty(context: TacticalContext): number {
  let penalty = 0;
  if (context.role === "landlord") penalty = 10;
  else if (
    context.farmerPosition === "before-landlord" &&
    context.memory.lastPlayer !== null &&
    context.memory.lastPlayer !== context.teammate
  ) {
    penalty = 4;
  }
  return penalty;
}

export function usesBomb(option: PlayOption | null): boolean {
  if (!option) return false;
  return (
    option.pattern.type === "bomb" ||
    option.pattern.type === "rocket" ||
    option.pattern.type === "four1" ||
    option.pattern.type === "four2"
  );
}

/**
 * 炸弹/四条的使用门槛：
 * - 能直接走完；
 * - 能压住即将走完的对手（残局封锁）；
 * - 夺权后只剩一手即可走完；
 * - 对手刚刚打出炸弹/王炸，必须顶住。
 * 首出炸弹除非能走完，否则不鼓励；真正的随机炸是弱智行为。
 */
export function bombUseJustified(
  context: TacticalContext,
  _option: PlayOption,
  afterTurns: number,
  finish: boolean,
): boolean {
  if (finish) return true;
  const last = context.memory.lastPlay;
  if (!last) return false;
  if (last.player === context.teammate) return false;
  if (context.minOpponentCount <= 2) return true;
  if (afterTurns <= 1) return true;
  return last.pattern.type === "bomb" || last.pattern.type === "rocket";
}

/**
 * 农民接手队友单牌后，是否还有继续打下去的资本：
 * - 出完这手就走完；
 * - 剩余牌里还有比队友这手更大的单牌；
 * - 剩余牌能一手出完。
 * 如果出完 2/王后只剩比队友这手更小的牌，而且不能一手走完，
 * 等于拆掉队友已经压住的牌权，不如 Pass。
 */
export function overtakeLeavesPlayable(
  hand: readonly number[],
  option: PlayOption,
  teammateRank: number,
): boolean {
  const remaining = hand.filter((card) => !option.cards.includes(card));
  if (remaining.length === 0) return true;
  if (remaining.some((card) => rankOf(card) > teammateRank)) return true;
  return generatePlays(remaining, null).some(
    (play) => play.cards.length === remaining.length,
  );
}

export function teammateOvertakeWorthwhile(
  context: TacticalContext,
  option: PlayOption,
  teammateRank: number,
): boolean {
  return overtakeLeavesPlayable(context.view.hand, option, teammateRank);
}

/**
 * 农民队友出牌时的提前接管：地主只剩 1 张、下一手就是地主、
 * 队友出一张较小的单牌，且自己能直接用 2 或王顶住时优先接管。
 * 但如果接管后只剩比队友这手更小的牌且不能一手走完，就不接管。
 */
export function emergencyTeammateOvertake(
  context: TacticalContext,
  options: readonly PlayOption[],
): PlayOption | null {
  if (context.role !== "farmer" || context.teammate === null) return null;
  const last = context.memory.lastPlay;
  if (!last || last.player !== context.teammate) return null;
  if (nextPlayer(context.view.player) !== context.landlord) return null;
  if (context.view.handCounts[context.landlord] !== 1) return null;
  if (last.pattern.type !== "single" || last.pattern.mainRank >= RANK_2) return null;
  const candidates = options.filter(
    (option) =>
      option.pattern.type === "single" &&
      option.pattern.mainRank > last.pattern.mainRank &&
      option.pattern.mainRank >= RANK_2,
  );
  const viable = candidates.filter((option) =>
    teammateOvertakeWorthwhile(context, option, last.pattern.mainRank),
  );
  if (viable.length === 0) return null;
  const maxRank = Math.max(...viable.map((option) => option.pattern.mainRank));
  return viable.find((option) => option.pattern.mainRank === maxRank) ?? null;
}
