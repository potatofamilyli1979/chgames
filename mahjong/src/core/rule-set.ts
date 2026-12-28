import { createTileSet } from "./tiles";
import { scoreMcr } from "./mcr";
import type { RuleSet, WinScoreInput } from "./types";

export const MCR_RULES: RuleSet = {
  id: "mcr",
  label: "国标麻将",
  description: "中国麻将竞赛规则：144 张牌、八番起和、截和制；花牌不加起和番。",
  tiles: createTileSet(),
  minFan: 8,
  flowersCountTowardMinimum: false,
  evaluateWin(input: WinScoreInput) {
    return scoreMcr(input);
  },
};

export const RULE_SETS: Record<string, RuleSet> = {
  [MCR_RULES.id]: MCR_RULES,
};

export function getRuleSet(id: string): RuleSet {
  const rules = RULE_SETS[id];
  if (!rules) throw new Error(`未知的麻将规则：${id}`);
  return rules;
}
