import type { Pattern } from "../core/pattern";

/** 点数 0..14（3..2、小王、大王）对应的语音片段 id。 */
export const RANK_VOICE_IDS = [
  "rank_3",
  "rank_4",
  "rank_5",
  "rank_6",
  "rank_7",
  "rank_8",
  "rank_9",
  "rank_10",
  "rank_j",
  "rank_q",
  "rank_k",
  "rank_a",
  "rank_2",
  "rank_small_joker",
  "rank_big_joker",
] as const;

/** 对子使用整词录音（对三到对二），不再拼接“对”和点数。 */
export const PAIR_VOICE_IDS = [
  "pair_3",
  "pair_4",
  "pair_5",
  "pair_6",
  "pair_7",
  "pair_8",
  "pair_9",
  "pair_10",
  "pair_j",
  "pair_q",
  "pair_k",
  "pair_a",
  "pair_2",
] as const;

export const PASS_VOICE_ID = "pass";
export const DOUBLE_VOICE_ID = "double";
export const NO_DOUBLE_VOICE_ID = "no_double";

/**
 * 一手牌对应的语音片段顺序。
 *
 * 例如：单张 3 -> ["rank_3"]；对 4 -> ["pair_4"]；
 * 炸弹 -> ["pattern_bomb"]。调用方按顺序播放即可。
 */
export function voiceClipsForPattern(pattern: Pattern): string[] {
  switch (pattern.type) {
    case "single":
      return [RANK_VOICE_IDS[pattern.mainRank]!];
    case "pair":
      return [PAIR_VOICE_IDS[pattern.mainRank]!];
    case "triple":
      return ["prefix_triple", RANK_VOICE_IDS[pattern.mainRank]!];
    case "triple1":
      return ["pattern_triple1"];
    case "triple2":
      return ["pattern_triple2"];
    case "straight":
      return ["pattern_straight"];
    case "pairStraight":
      return ["pattern_pair_straight"];
    case "plane":
      return ["pattern_plane"];
    case "plane1":
    case "plane2":
      return ["pattern_plane_wings"];
    case "four1":
      return ["pattern_four1"];
    case "four2":
      return ["pattern_four2"];
    case "bomb":
      return ["pattern_bomb"];
    case "rocket":
      return ["pattern_rocket"];
    default:
      return [];
  }
}
