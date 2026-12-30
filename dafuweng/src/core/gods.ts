import type { GodId, Gods } from "./types";

export const GOD_IDS: readonly GodId[] = ["caishen", "shuaishen", "lucky"];

export const GOD_NAMES: Record<GodId, string> = {
  caishen: "财神",
  shuaishen: "衰神",
  lucky: "幸运星",
};

export const GOD_GLYPHS: Record<GodId, string> = {
  caishen: "财",
  shuaishen: "衰",
  lucky: "幸",
};

export const GOD_HINTS: Record<GodId, string> = {
  caishen: "收取的过路费 ×1.5",
  shuaishen: "支付的过路费 ×1.5",
  lucky: "产业免疫天灾，事件收益 ×1.5",
};

export const GOD_COLORS: Record<GodId, string> = {
  caishen: "#d7a33d",
  shuaishen: "#8b6d9b",
  lucky: "#4f9a71",
};

export function emptyGods(): Gods {
  return { caishen: 0, shuaishen: 0, lucky: 0 };
}

export function hasGod(gods: Gods, god: GodId): boolean {
  return (gods[god] ?? 0) > 0;
}

export function activeGods(gods: Gods): Array<{ god: GodId; turns: number }> {
  return GOD_IDS.filter((god) => (gods[god] ?? 0) > 0).map((god) => ({
    god,
    turns: gods[god],
  }));
}
