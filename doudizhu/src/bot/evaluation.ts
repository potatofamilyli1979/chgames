import {
  RANK_2,
  RANK_A,
  RANK_BIG_JOKER,
  RANK_COUNT,
  RANK_SMALL_JOKER,
  countRanks,
} from "../core/cards";
import type { Pattern } from "../core/pattern";
import type { PlayOption } from "../core/generate";
import type { TacticalContext } from "./context";
import { HandPlanBudgetError, type HandPlan } from "./handPlan";
import { estimateTurns } from "./heuristic";
import {
  bombUseJustified,
  feedRisk,
  passRolePenalty,
  suppression,
  teammateBenefit,
  usesBomb,
} from "./strategy";

/** 牌力价值表（可配置）。rank: 3..7=0, J/Q=6, K=10, A=20, 2=30, 小王=45, 大王=50。 */
export const CARD_VALUES: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0, 6, 6, 10, 20, 30, 45, 50,
];
export const BOMB_VALUE = 80;
export const ROCKET_VALUE = 100;

export interface ScoreWeights {
  /** 减少手数。 */
  turnsReduction: number;
  /** 走完。 */
  finish: number;
  /** 牌权收益。 */
  lead: number;
  /** 控制牌保留。 */
  control: number;
  /** 队友收益。 */
  teammate: number;
  /** 对手压制。 */
  suppression: number;
  /** 拆牌惩罚。 */
  split: number;
  /** 大牌消耗。 */
  bigCard: number;
  /** 送牌风险。 */
  feedRisk: number;
  /** 炸弹风险。 */
  bombRisk: number;
}

export const DEFAULT_WEIGHTS: ScoreWeights = {
  turnsReduction: 40,
  finish: 100,
  lead: 20,
  control: 15,
  teammate: 25,
  suppression: 25,
  split: 20,
  bigCard: 10,
  feedRisk: 20,
  bombRisk: 15,
};

export interface ScoreFeatures {
  turnsReduction: number;
  finish: number;
  lead: number;
  controlRetention: number;
  teammateBenefit: number;
  suppression: number;
  splitPenalty: number;
  bigCardCost: number;
  feedRisk: number;
  bombRisk: number;
}

export interface Candidate {
  /** null 表示 Pass。 */
  option: PlayOption | null;
  pass: boolean;
}

export interface EvaluatedCandidate extends Candidate {
  features: ScoreFeatures;
  afterTurns: number;
  finish: boolean;
  baseScore: number;
  bombJustified: boolean;
  usesBomb: boolean;
  rolePassPenalty: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** 顺子/连对/飞机按长度加权。 */
export function sequencePatternBonus(pattern: Pattern): number {
  switch (pattern.type) {
    case "straight":
      return 2 * pattern.length;
    case "pairStraight":
      return 3 * (pattern.length / 2);
    case "plane":
      return 4 * (pattern.length / 3);
    case "plane1":
      return 5 * (pattern.length / 4);
    case "plane2":
      return 6 * (pattern.length / 5);
    default:
      return 0;
  }
}

function sequencePotential(counts: readonly number[]): number {
  let bonus = 0;
  const runBonus = (minCount: number, minLength: number, step: number): void => {
    let run = 0;
    for (let rank = 0; rank <= RANK_A + 1; rank++) {
      const ok = rank <= RANK_A && counts[rank]! >= minCount;
      if (ok) {
        run++;
      } else {
        if (run >= minLength) bonus += (run - minLength + 1) * step;
        run = 0;
      }
    }
  };
  runBonus(1, 5, 4);
  runBonus(2, 3, 5);
  runBonus(3, 2, 6);
  return bonus;
}

/** 手牌控制力估值：炸弹/王炸 + 高张 + 长牌型结构。 */
export function handControlValue(inputCounts: readonly number[]): number {
  const counts = inputCounts;
  let value = 0;
  if (counts[13]! > 0 && counts[14]! > 0) {
    value += ROCKET_VALUE;
  } else {
    value += counts[13]! * CARD_VALUES[13]! + counts[14]! * CARD_VALUES[14]!;
  }
  for (let rank = 0; rank <= 12; rank++) {
    const count = counts[rank]!;
    value += count >= 4 ? BOMB_VALUE : count * CARD_VALUES[rank]!;
  }
  return value + sequencePotential(counts);
}

export function usedCardsValue(used: readonly number[]): number {
  let value = 0;
  if (used[13]! > 0 && used[14]! > 0) {
    value += ROCKET_VALUE;
  } else {
    value += used[13]! * CARD_VALUES[13]! + used[14]! * CARD_VALUES[14]!;
  }
  for (let rank = 0; rank <= 12; rank++) {
    const count = used[rank]!;
    value += count >= 4 ? BOMB_VALUE : count * CARD_VALUES[rank]!;
  }
  return value;
}

function numberOfBombs(counts: readonly number[]): number {
  let bombs = 0;
  for (let rank = 0; rank <= 12; rank++) if (counts[rank]! >= 4) bombs++;
  if (counts[13]! > 0 && counts[14]! > 0) bombs++;
  return bombs;
}

function higherPatternUnits(pattern: Pattern, counts: readonly number[]): number {
  const above = (rank: number): number => counts[rank]!;
  if (pattern.type === "single") {
    let units = 0;
    for (let rank = pattern.mainRank + 1; rank < RANK_COUNT; rank++) units += above(rank);
    return units;
  }
  if (pattern.type === "pair") {
    let units = 0;
    for (let rank = pattern.mainRank + 1; rank <= RANK_A; rank++) units += Math.floor(above(rank) / 2);
    return units;
  }
  if (pattern.type === "triple" || pattern.type === "triple1" || pattern.type === "triple2") {
    let units = 0;
    for (let rank = pattern.mainRank + 1; rank <= RANK_A; rank++) units += Math.floor(above(rank) / 3);
    return units;
  }
  if (pattern.type === "straight") {
    let units = 0;
    const maxStart = RANK_A - pattern.length + 1;
    for (let start = pattern.mainRank + 1; start <= maxStart; start++) {
      let ok = true;
      for (let rank = start; rank < start + pattern.length; rank++) {
        if (counts[rank]! < 1) {
          ok = false;
          break;
        }
      }
      if (ok) units++;
    }
    return units;
  }
  if (pattern.type === "pairStraight") {
    const pairCount = pattern.length / 2;
    let units = 0;
    const maxStart = RANK_A - pairCount + 1;
    for (let start = pattern.mainRank + 1; start <= maxStart; start++) {
      let ok = true;
      for (let rank = start; rank < start + pairCount; rank++) {
        if (counts[rank]! < 2) {
          ok = false;
          break;
        }
      }
      if (ok) units++;
    }
    return units;
  }
  if (pattern.type === "plane" || pattern.type === "plane1" || pattern.type === "plane2") {
    const bodyCount =
      pattern.type === "plane"
        ? pattern.length / 3
        : pattern.type === "plane1"
          ? pattern.length / 4
          : pattern.length / 5;
    let units = 0;
    const maxStart = RANK_A - bodyCount + 1;
    for (let start = pattern.mainRank + 1; start <= maxStart; start++) {
      let ok = true;
      for (let rank = start; rank < start + bodyCount; rank++) {
        if (counts[rank]! < 3) {
          ok = false;
          break;
        }
      }
      if (ok) units++;
    }
    return units;
  }
  if (pattern.type === "four1" || pattern.type === "four2") {
    let units = 0;
    for (let rank = pattern.mainRank + 1; rank <= RANK_A; rank++) {
      if (counts[rank]! >= 4) units++;
    }
    return units;
  }
  return 0;
}

/** 估算这手牌打出后，牌权仍留在自己/队友一边的概率化收益。 */
export function leadScore(
  context: TacticalContext,
  option: PlayOption,
): number {
  const counts = context.memory.outstanding;
  const type = option.pattern.type;
  if (type === "rocket") return 1;
  if (type === "bomb") {
    let higher = 0;
    for (let rank = option.pattern.mainRank + 1; rank <= RANK_A; rank++) {
      if (counts[rank]! >= 4) higher++;
    }
    const rocket = counts[13]! > 0 && counts[14]! > 0;
    return clamp01(1 / (1 + 0.5 * higher + (rocket ? 0.4 : 0)));
  }
  const units = higherPatternUnits(option.pattern, counts);
  const factor =
    type === "single"
      ? 0.25
      : type === "pair"
        ? 0.3
        : type === "triple" || type === "triple1" || type === "triple2"
          ? 0.4
          : 0.15;
  const bombs = numberOfBombs(counts);
  // 过牌只是弱信号：对手曾经对同一牌型过牌，略微降低他还能接住的威胁估计。
  let passDiscount = 1;
  for (const player of context.opponents) {
    const passCount = context.memory.passesByPattern[player]?.[type] ?? 0;
    if (passCount > 0) passDiscount *= Math.pow(0.97, Math.min(3, passCount));
  }
  return clamp01(1 / (1 + factor * units * passDiscount + 0.35 * bombs));
}

export function splitPenaltyForPlan(beforePlan: HandPlan, used: readonly number[]): number {
  const remainingAction = used.slice();
  const groups = beforePlan.groups.filter(
    (group) => group.type !== "single" && group.counts.reduce((sum, count) => sum + count, 0) > 0,
  );
  const sizeOf = (group: HandPlan["groups"][number]): number =>
    group.counts.reduce((sum, count) => sum + count, 0);
  const sorted = groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => sizeOf(b.group) - sizeOf(a.group));
  const consumed = new Set<number>();
  for (const { group, index } of sorted) {
    let fits = true;
    for (let rank = 0; rank < RANK_COUNT; rank++) {
      if (group.counts[rank]! > remainingAction[rank]!) {
        fits = false;
        break;
      }
    }
    if (fits) {
      for (let rank = 0; rank < RANK_COUNT; rank++) remainingAction[rank] = remainingAction[rank]! - group.counts[rank]!;
      consumed.add(index);
    }
  }

  let penalty = 0;
  for (let index = 0; index < groups.length; index++) {
    if (consumed.has(index)) continue;
    const group = groups[index]!;
    let overlap = 0;
    for (let rank = 0; rank < RANK_COUNT; rank++) {
      const take = Math.min(group.counts[rank]!, remainingAction[rank]!);
      overlap += take;
      remainingAction[rank] = remainingAction[rank]! - take;
    }
    if (overlap === 0) continue;
    const type = group.type;
    if (type === "bomb" || type === "rocket") penalty += 1;
    else if (type === "four1" || type === "four2") penalty += 0.8;
    else if (type === "straight" || type === "pairStraight" || type === "plane" || type === "plane1" || type === "plane2") penalty += 0.6;
    else if (type === "triple" || type === "triple1" || type === "triple2") penalty += 0.35;
    else if (type === "pair") penalty += 0.2;
  }
  return penalty;
}

/**
 * 领出阶段把 2/王/大对子当试探牌打，通常是在浪费控制牌。
 * 自己手牌还多、对手也还没进入残局时，给高张领出一个额外的“大牌消耗”；
 * 进入残局或自己只剩几手牌后，这个限制自然解除。顺子/连对/飞机按长度
 * 计算价值，不在这里额外惩罚。
 */
function earlyLeadHighCardCost(context: TacticalContext, option: PlayOption | null, pass: boolean): number {
  if (pass || !option) return 0;
  if (context.memory.lastPlay !== null) return 0;
  if (context.endgameLevel !== 0) return 0;
  if (context.view.hand.length <= 5) return 0;
  const type = option.pattern.type;
  if (
    type !== "single" &&
    type !== "pair" &&
    type !== "triple" &&
    type !== "triple1" &&
    type !== "triple2"
  ) {
    return 0;
  }
  const rank = option.pattern.mainRank;
  if (rank >= RANK_BIG_JOKER) return 2.5;
  if (rank === RANK_SMALL_JOKER) return 2.3;
  if (rank === RANK_2) return 2;
  if (rank === 11) return 0.8; // A
  if (rank === 10) return 0.3; // K
  if (rank >= 7) return 0.15; // 10/J/Q
  return 0;
}

/**
 * 最后阶段的拆牌惩罚衰减：剩牌越少，越不应该为了保留三带/顺子/对子而放弃抢牌权。
 * 5 张以内线性衰减，最低保留 25%。
 */
export function splitPenaltyWeightForHandSize(handSize: number): number {
  if (handSize >= 5) return 1;
  return 0.25 + 0.75 * (Math.max(0, handSize) / 5);
}

function weightsFor(context: TacticalContext): ScoreWeights {
  const weights: ScoreWeights = { ...DEFAULT_WEIGHTS };
  if (context.role === "farmer") {
    weights.teammate *= 1.25;
    if (context.farmerPosition === "after-landlord") weights.teammate *= 1.1;
    if (context.farmerPosition === "before-landlord") {
      weights.lead *= 1.1;
      weights.feedRisk *= 1.1;
    }
  } else {
    weights.suppression *= 1.15;
  }
  if (context.endgameLevel > 0) {
    weights.suppression *= context.endgameLevel === 2 ? 1.6 : 1.25;
    weights.feedRisk *= context.endgameLevel === 2 ? 1.6 : 1.25;
    weights.teammate *= 1.2;
  }
  weights.split *= splitPenaltyWeightForHandSize(context.view.hand.length);
  return weights;
}

export function evaluateCandidate(
  context: TacticalContext,
  option: PlayOption | null,
  pass: boolean,
): EvaluatedCandidate {
  const solver = context.solver;
  const used = option ? countRanks(option.cards) : new Array<number>(RANK_COUNT).fill(0);
  const afterCounts = context.beforeCounts.map((count, rank) => count - used[rank]!);
  const remainingCards = afterCounts.reduce((sum, count) => sum + count, 0);
  const finish = remainingCards === 0;
  let afterTurns = context.beforeTurns;
  if (!pass) {
    try {
      afterTurns = solver.turns(afterCounts);
    } catch (error) {
      if (error instanceof HandPlanBudgetError) afterTurns = estimateTurns(afterCounts);
      else throw error;
    }
  }

  const lead = option ? leadScore(context, option) : 0;
  const afterControl = handControlValue(afterCounts);
  const beforeControl = handControlValue(context.beforeCounts);
  const controlRetention =
    beforeControl > 0 ? Math.min(1, afterControl / beforeControl) : 1;
  const teammate = teammateBenefit(context, option, pass);
  const supp = suppression(context, option, lead, pass);
  const feed = feedRisk(context, option, lead, pass);
  const bombRisk = option && usesBomb(option) ? (bombUseJustified(context, option, afterTurns, finish) ? 0.15 : 1) : 0;
  const bigCardCost =
    option && !pass
      ? (usedCardsValue(used) + sequencePatternBonus(option.pattern)) / 100 +
        earlyLeadHighCardCost(context, option, pass)
      : 0;
  const splitPenalty = option && !pass ? splitPenaltyForPlan(context.beforePlan, used) : 0;

  const features: ScoreFeatures = {
    turnsReduction: pass ? 0 : context.beforeTurns - afterTurns,
    finish: finish ? 1 : 0,
    lead,
    controlRetention,
    teammateBenefit: teammate,
    suppression: supp,
    splitPenalty,
    bigCardCost,
    feedRisk: feed,
    bombRisk,
  };
  const weights = weightsFor(context);
  const baseScore =
    -passRolePenalty(context) +
    weights.turnsReduction * features.turnsReduction +
    weights.finish * features.finish +
    weights.lead * features.lead +
    weights.control * features.controlRetention +
    weights.teammate * features.teammateBenefit +
    weights.suppression * features.suppression -
    weights.split * features.splitPenalty -
    weights.bigCard * features.bigCardCost -
    weights.feedRisk * features.feedRisk -
    weights.bombRisk * features.bombRisk;

  return {
    option,
    pass,
    features,
    afterTurns,
    finish,
    baseScore,
    bombJustified: option ? bombUseJustified(context, option, afterTurns, finish) : false,
    usesBomb: option ? usesBomb(option) : false,
    rolePassPenalty: pass ? passRolePenalty(context) : 0,
  };
}
