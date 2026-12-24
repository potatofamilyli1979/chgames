import type { Pattern } from "./core/pattern";

/** 需要全屏/大特效的牌型。单张、对子、三张等基础牌型不放大特效。 */
export type SpecialEffectKind =
  | "straight"
  | "chain"
  | "plane"
  | "triple"
  | "four"
  | "bomb"
  | "rocket";

export interface PlayEffect {
  kind: SpecialEffectKind;
  label: string;
  id: string;
}

export const SPECIAL_EFFECT_DURATION: Record<SpecialEffectKind, number> = {
  straight: 900,
  chain: 1100,
  plane: 1600,
  triple: 900,
  four: 1100,
  // 新的炸弹特效（DouDizhuBombEffect）完整播放 3 秒。
  bomb: 3000,
  rocket: 1800,
};

export function specialEffectForPattern(pattern: Pattern): SpecialEffectKind | null {
  switch (pattern.type) {
    case "straight":
      return "straight";
    case "pairStraight":
      return "chain";
    case "plane":
    case "plane1":
    case "plane2":
      return "plane";
    case "triple1":
    case "triple2":
      return "triple";
    case "four1":
    case "four2":
      return "four";
    case "bomb":
      return "bomb";
    case "rocket":
      return "rocket";
    default:
      return null;
  }
}
