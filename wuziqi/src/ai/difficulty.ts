export type Difficulty = "easy" | "normal" | "hard";

export interface DifficultyOption {
  id: Difficulty;
  label: string;
  /** Rapfi 每步思考上限（毫秒）。 */
  timeMs: number;
  /** Rapfi 的 alpha-beta 棋力，0–100。 */
  strength: number;
  /** 搜索深度上限。 */
  maxDepth: number;
  /** 搜索节点上限；0 表示不限制。 */
  maxNode: number;
  /** 候选范围 0–5，越小越保守、越快。 */
  caution: number;
  detail: string;
}

export const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  {
    id: "easy",
    label: "入门",
    timeMs: 80,
    strength: 20,
    maxDepth: 4,
    maxNode: 3000,
    caution: 1,
    detail: "Rapfi 最多 4 层、最多 80 毫秒的浅层快棋，适合刚接触五子棋",
  },
  {
    id: "normal",
    label: "普通",
    timeMs: 250,
    strength: 65,
    maxDepth: 12,
    maxNode: 50000,
    caution: 2,
    detail: "Rapfi 最多 12 层、最多 250 毫秒，兼顾棋力与响应",
  },
  {
    id: "hard",
    label: "高手",
    timeMs: 800,
    strength: 100,
    maxDepth: 64,
    maxNode: 0,
    caution: 3,
    detail: "Rapfi 最多 64 层、最多 800 毫秒，完整搜索强度",
  },
];

export const DEFAULT_DIFFICULTY: Difficulty = "normal";

export function difficultyOption(difficulty: Difficulty): DifficultyOption {
  return (
    DIFFICULTY_OPTIONS.find((option) => option.id === difficulty) ?? DIFFICULTY_OPTIONS[1]
  );
}
