import {
  countRanks,
  rankLabel,
  rankOf,
  sortCards,
} from "../core/cards";
import { generatePlays, type PlayOption } from "../core/generate";
import { beats, type Pattern, type PatternType } from "../core/pattern";
import { sequencePatternBonus, splitPenaltyForPlan, usedCardsValue } from "../bot/evaluation";
import { HandPlanBudgetError, HandPlanSolver, type HandPlan } from "../bot/handPlan";
import { estimateTurns } from "../bot/heuristic";

export type AnchorPreference = "simple" | "long" | null;

export interface AutoPlayCandidate extends PlayOption {
  anchorUse: number;
  match: number;
  finish: boolean;
  isSimple: boolean;
  isLong: boolean;
  isBomb: boolean;
  isAttachment: boolean;
  reduce: number;
  /** 手牌张数，优先保留更长的牌型。 */
  length: number;
  breakPenalty: number;
  bigCost: number;
  rank: number;
  label: string;
  /** 这是三带/四带/飞机带的主体，尚未带牌；需要玩家再点牌补足。 */
  pendingAttachment: boolean;
}

export interface AutoCandidateOptions {
  /** 当前回合已经生成的合法出牌；传了就不再重复 generatePlays。 */
  allPlays?: readonly PlayOption[];
  preference?: AnchorPreference;
  maxCandidates?: number;
}

const SIMPLE_TYPES: ReadonlySet<PatternType> = new Set([
  "single",
  "pair",
  "triple",
  "bomb",
  "rocket",
]);

const LONG_TYPES: ReadonlySet<PatternType> = new Set([
  "straight",
  "pairStraight",
  "plane",
  "plane1",
  "plane2",
]);

const ATTACHMENT_TYPES: ReadonlySet<PatternType> = new Set([
  "triple1",
  "triple2",
  "plane1",
  "plane2",
  "four1",
  "four2",
]);

const BOMB_TYPES: ReadonlySet<PatternType> = new Set(["bomb", "rocket"]);

const DEFAULT_MAX_CANDIDATES = 12;

function uniqueRanks(cards: readonly number[]): number[] {
  return [...new Set(cards.map(rankOf))].sort((a, b) => a - b);
}

function runLabel(cards: readonly number[], prefix: string): string {
  return `${prefix}${uniqueRanks(cards).map(rankLabel).join("")}`;
}

function attachmentWingLabel(
  cards: readonly number[],
  pattern: Pattern,
): string {
  if (pattern.type === "plane1" || pattern.type === "plane2") {
    const triples = pattern.length / (pattern.type === "plane1" ? 4 : 5);
    const body = new Set(
      Array.from({ length: triples }, (_, offset) => pattern.mainRank + offset),
    );
    return uniqueRanks(cards.filter((card) => !body.has(rankOf(card))))
      .map(rankLabel)
      .join("");
  }
  return uniqueRanks(cards.filter((card) => rankOf(card) !== pattern.mainRank))
    .map(rankLabel)
    .join("");
}

/** 生成候选条上的紧凑标签，例如“单3”“顺子3456789”“王炸”。 */
export function autoCandidateLabel(pattern: Pattern, cards: readonly number[]): string {
  const main = rankLabel(pattern.mainRank);
  switch (pattern.type) {
    case "single":
      return `单${main}`;
    case "pair":
      return `对${main}`;
    case "triple":
      return `三${main}`;
    case "straight":
      return runLabel(cards, "顺子");
    case "pairStraight": {
      const paired = uniqueRanks(cards)
        .map((rank) => `${rankLabel(rank)}${rankLabel(rank)}`)
        .join("");
      return `连对${paired}`;
    }
    case "plane":
      return runLabel(cards, "飞机");
    case "triple1":
      return `三${main}带${attachmentWingLabel(cards, pattern)}`;
    case "triple2":
      return `三${main}带对${attachmentWingLabel(cards, pattern)}`;
    case "plane1":
      return `飞机${main}带${attachmentWingLabel(cards, pattern)}`;
    case "plane2":
      return `飞机${main}带对${attachmentWingLabel(cards, pattern)}`;
    case "four1":
      return `四${main}带${attachmentWingLabel(cards, pattern)}`;
    case "four2":
      return `四${main}带对${attachmentWingLabel(cards, pattern)}`;
    case "bomb":
      return `炸弹${main}`;
    case "rocket":
      return "王炸";
  }
}

function isSimpleType(type: PatternType): boolean {
  return SIMPLE_TYPES.has(type);
}

function isLongType(type: PatternType): boolean {
  return LONG_TYPES.has(type);
}

function isAttachmentType(type: PatternType): boolean {
  return ATTACHMENT_TYPES.has(type);
}

/** 单张/对子/三张（不含炸弹、王炸）的普通简单牌型。 */
export function isPlainSimpleCandidate(candidate: AutoPlayCandidate): boolean {
  return candidate.isSimple && !candidate.isBomb;
}

interface PlaySeed {
  play: PlayOption;
  pendingAttachment: boolean;
}

/**
 * 三带/四带/飞机带只向候选条暴露主体，带的牌交给玩家自己再点。
 * 只有锚点牌属于该带牌牌型的主体时才转换；悬停翅膀牌时不再列出带牌组合。
 */
function attachmentBodyFor(play: PlayOption, anchorRank: number): PlayOption | null {
  const pattern = play.pattern;
  let bodyPattern: Pattern;
  let bodyTriples = 0;

  switch (pattern.type) {
    case "triple1":
    case "triple2":
      if (anchorRank !== pattern.mainRank) return null;
      bodyPattern = { type: "triple", mainRank: pattern.mainRank, length: 3 };
      break;
    case "four1":
    case "four2":
      if (anchorRank !== pattern.mainRank) return null;
      bodyPattern = { type: "bomb", mainRank: pattern.mainRank, length: 4 };
      break;
    case "plane1":
    case "plane2":
      bodyTriples = pattern.length / (pattern.type === "plane1" ? 4 : 5);
      if (
        anchorRank < pattern.mainRank ||
        anchorRank >= pattern.mainRank + bodyTriples
      ) {
        return null;
      }
      bodyPattern = {
        type: "plane",
        mainRank: pattern.mainRank,
        length: bodyTriples * 3,
      };
      break;
    default:
      return null;
  }

  const bodyCards =
    bodyPattern.type === "plane"
      ? play.cards.filter((card) => {
          const rank = rankOf(card);
          return rank >= pattern.mainRank && rank < pattern.mainRank + bodyTriples;
        })
      : play.cards.filter((card) => rankOf(card) === pattern.mainRank);

  return { cards: bodyCards, pattern: bodyPattern };
}

/**
 * 取包含锚点牌的指定张数同点数牌。
 * 规则来自 auto.md：锚点本身优先，其次向左取，再向右取。
 */
function pickRankCards(
  sameRankCards: readonly number[],
  anchorIndex: number,
  count: number,
): number[] {
  const selected = [sameRankCards[anchorIndex]!];
  for (let index = anchorIndex - 1; index >= 0 && selected.length < count; index--) {
    selected.push(sameRankCards[index]!);
  }
  for (
    let index = anchorIndex + 1;
    index < sameRankCards.length && selected.length < count;
    index++
  ) {
    selected.push(sameRankCards[index]!);
  }
  return selected;
}

function safeBeforePlan(
  solver: HandPlanSolver,
  handCounts: readonly number[],
): { plan: HandPlan; turns: number } {
  try {
    const plan = solver.plan(handCounts);
    return { plan, turns: plan.turns };
  } catch (error) {
    if (!(error instanceof HandPlanBudgetError)) throw error;
    return {
      plan: { turns: estimateTurns(handCounts), groups: [] },
      turns: estimateTurns(handCounts),
    };
  }
}

function safeTurns(
  solver: HandPlanSolver,
  counts: readonly number[],
): number {
  try {
    return solver.turns(counts);
  } catch (error) {
    if (!(error instanceof HandPlanBudgetError)) throw error;
    return estimateTurns(counts);
  }
}

/**
 * 生成鼠标悬停锚点的候选：
 * - 三带/四带/飞机带只给主体，带的牌由玩家再点；
 * - 顺子/连对/飞机只留最长组合；
 * - 同点数二/三张默认整组，简单牌型与拆牌候选仍会保留。
 * 锚点牌的具体花色会保留在候选 cards 中，方便直接高亮整组牌。
 */
export function candidatesForAnchor(
  hand: readonly number[],
  previous: Pattern | null,
  anchorCard: number,
  options: AutoCandidateOptions = {},
): AutoPlayCandidate[] {
  const anchorRank = rankOf(anchorCard);
  const sameRankCards = hand.filter((card) => rankOf(card) === anchorRank);
  const anchorIndex = sameRankCards.indexOf(anchorCard);
  if (anchorIndex < 0) return [];

  const n = sameRankCards.length;
  const i = anchorIndex + 1;
  const k = n - i + 1;
  const allPlays = options.allPlays ?? generatePlays(hand, previous);
  const maxCandidates = options.maxCandidates ?? DEFAULT_MAX_CANDIDATES;
  const preference = options.preference ?? null;
  const handCounts = countRanks(hand);
  const solver = new HandPlanSolver();
  solver.prime(handCounts);
  const before = safeBeforePlan(solver, handCounts);

  const seeds: PlaySeed[] = [];
  for (const play of allPlays) {
    if (previous && !beats(play.pattern, previous)) continue;
    if (ATTACHMENT_TYPES.has(play.pattern.type)) {
      const body = attachmentBodyFor(play, anchorRank);
      if (body) {
        seeds.push({
          play: body,
          // 例如跟三带一时，三张主体本身压不过上一手，等玩家补上带牌。
          pendingAttachment: Boolean(previous && !beats(body.pattern, previous)),
        });
      }
      continue;
    }
    seeds.push({ play, pendingAttachment: false });
  }

  const candidates: AutoPlayCandidate[] = [];
  for (const seed of seeds) {
    const play = seed.play;
    const anchorUse = play.cards.reduce(
      (count, card) => count + (rankOf(card) === anchorRank ? 1 : 0),
      0,
    );
    if (anchorUse === 0) continue;

    const chosenAnchorCards = pickRankCards(sameRankCards, anchorIndex, anchorUse);
    const cards = sortCards([
      ...play.cards.filter((card) => rankOf(card) !== anchorRank),
      ...chosenAnchorCards,
    ]);
    const used = countRanks(play.cards);
    const remainingCounts = handCounts.map((count, rank) => count - used[rank]!);
    const afterTurns = safeTurns(solver, remainingCounts);
    const finish = cards.length === hand.length;
    const type = play.pattern.type;

    candidates.push({
      ...play,
      cards,
      anchorUse,
      match: Math.abs(anchorUse - k),
      finish,
      isSimple: isSimpleType(type),
      isLong: isLongType(type),
      isBomb: BOMB_TYPES.has(type),
      isAttachment: isAttachmentType(type),
      pendingAttachment: seed.pendingAttachment,
      reduce: before.turns - afterTurns,
      length: cards.length,
      breakPenalty: splitPenaltyForPlan(before.plan, used),
      bigCost: usedCardsValue(used) + sequencePatternBonus(play.pattern),
      rank: play.pattern.mainRank,
      label: autoCandidateLabel(play.pattern, cards),
    });
  }

  // 同一个主体可能从多种带牌变体里重复推导出来；保留非“待带牌”的那份。
  const unique = new Map<string, AutoPlayCandidate>();
  for (const candidate of candidates) {
    const key = `${candidate.pattern.type}:${candidate.pattern.mainRank}:${candidate.cards.join(",")}`;
    const existing = unique.get(key);
    if (!existing || (existing.pendingAttachment && !candidate.pendingAttachment)) {
      unique.set(key, candidate);
    }
  }
  const deduped = [...unique.values()];

  // 同点数二张/三张按鼠标在组内的位置只保留对应张数：第一张整组、
  // 第二张少一张、第三张再少一张。其他单张/对子/三张改由悬停另一张牌得到，
  // 候选条只负责展示顺子、连对、飞机、炸弹等“其他牌型”。
  const positionalPlainType: PatternType | null =
    k === 1 ? "single" : k === 2 ? "pair" : k === 3 ? "triple" : null;
  const plainSimpleTypes: ReadonlySet<PatternType> = new Set(["single", "pair", "triple"]);
  const positioned = deduped.filter(
    (candidate) =>
      !plainSimpleTypes.has(candidate.pattern.type) ||
      candidate.pattern.type === positionalPlainType,
  );

  // 顺子保留最长的两种（例如 3445566778899 的 3456789、456789），
  // 连对/飞机只保留最长的一种。更短序列可通过选中后逐张删减得到，
  // 避免候选条被大量长度变体淹没。
  const straightCandidates = positioned
    .filter((candidate) => candidate.pattern.type === "straight")
    .sort(
      (left, right) =>
        right.pattern.length - left.pattern.length ||
        right.pattern.mainRank - left.pattern.mainRank,
    )
    .slice(0, 2);
  const keptStraights = new Set(straightCandidates);
  const longestByType = new Map<PatternType, number>();
  for (const candidate of positioned) {
    if (!LONG_TYPES.has(candidate.pattern.type) || candidate.pattern.type === "straight") {
      continue;
    }
    longestByType.set(
      candidate.pattern.type,
      Math.max(longestByType.get(candidate.pattern.type) ?? 0, candidate.pattern.length),
    );
  }
  const collapsed = positioned.filter((candidate) => {
    if (candidate.pattern.type === "straight") return keptStraights.has(candidate);
    if (!LONG_TYPES.has(candidate.pattern.type)) return true;
    return candidate.pattern.length === longestByType.get(candidate.pattern.type);
  });

  const compareCandidates = (
    left: AutoPlayCandidate,
    right: AutoPlayCandidate,
  ): number => {
    if (left.finish !== right.finish) return left.finish ? -1 : 1;
    // 炸弹/王炸默认不预选；只有一手走完或没有普通候选时才排到前面。
    if (left.isBomb !== right.isBomb) return left.isBomb ? 1 : -1;

    const simpleFirst = preference === "simple" || (preference === null && n === 1);
    const longFirst = preference === "long";
    if (simpleFirst) {
      if (left.isSimple !== right.isSimple) return left.isSimple ? -1 : 1;
      if (left.match !== right.match) return left.match - right.match;
      if (left.isLong !== right.isLong) return left.isLong ? 1 : -1;
    } else if (longFirst) {
      if (left.isLong !== right.isLong) return left.isLong ? -1 : 1;
      if (left.match !== right.match) return left.match - right.match;
    } else if (left.match !== right.match) {
      return left.match - right.match;
    }

    if (left.isAttachment !== right.isAttachment) return left.isAttachment ? 1 : -1;
    if (left.reduce !== right.reduce) return right.reduce - left.reduce;
    if (left.length !== right.length) return right.length - left.length;
    if (left.breakPenalty !== right.breakPenalty) return left.breakPenalty - right.breakPenalty;
    if (left.bigCost !== right.bigCost) return left.bigCost - right.bigCost;
    if (left.rank !== right.rank) return left.rank - right.rank;
    return left.cards.join(",").localeCompare(right.cards.join(","));
  };
  collapsed.sort(compareCandidates);

  const filtered = collapsed;
  let result: AutoPlayCandidate[];
  if (filtered.length <= maxCandidates) {
    result = filtered;
  } else {
    // 单张/对子/三张/炸弹/王炸是玩家随时可切回的“简单牌型”，即使候选条
    // 已满也要为它们保留位置，避免 333444 带牌变体把单3、对3全部挤掉。
    const simpleCountByType: Partial<Record<PatternType, number>> = {
      single: 1,
      pair: 2,
      triple: 3,
      bomb: 4,
      rocket: 1,
    };
    const required = filtered.filter(
      (candidate) => simpleCountByType[candidate.pattern.type] === candidate.anchorUse,
    );
    const requiredSet = new Set(required);
    const optional = filtered.filter((candidate) => !requiredSet.has(candidate));
    const slots = Math.max(0, maxCandidates - required.length);
    result = [...required, ...optional.slice(0, slots)].sort(compareCandidates);
  }

  // 同点数牌按鼠标位置预选：第一张整组、第二张拆一张……；
  // 顺子等其他牌型仍在候选条里作为可切换项。显式 Shift 长牌型优先。
  // 四张同点数时 k=4 的“整组”是炸弹，仍不默认预选，交由玩家自己选择。
  if (positionalPlainType && preference !== "long") {
    const positional = result.find(
      (candidate) =>
        candidate.pattern.type === positionalPlainType && candidate.anchorUse === k,
    );
    if (
      positional &&
      result[0] !== positional &&
      !result.some((candidate) => candidate !== positional && candidate.finish)
    ) {
      result = [positional, ...result.filter((candidate) => candidate !== positional)];
    }
  }
  return result;
}
