export type Difficulty = "easy" | "normal" | "hard";
export type EngineKind = "gnugo" | "katago";

export interface DifficultyOption {
  id: Difficulty;
  label: string;
  /** 默认引擎；KataGo 失败时会降级到同名 level 的 GNU Go。 */
  engine: EngineKind;
  /** GNU Go 的 level 指令，0–10。 */
  level: number;
  /** KataGo 每次搜索的模拟次数。 */
  sims?: number;
  detail: string;
}

export const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  {
    id: "easy",
    label: "入门",
    engine: "gnugo",
    level: 1,
    detail: "GNU Go 1 级，落子很快，适合刚学棋",
  },
  {
    id: "normal",
    label: "普通",
    engine: "gnugo",
    level: 5,
    detail: "GNU Go 5 级，兼顾棋力与响应",
  },
  {
    id: "hard",
    label: "高手",
    engine: "katago",
    level: 10,
    sims: 8,
    detail: "KataGo b10c128 int8，8 次模拟；首次加载约 18MB，失败自动降级 GNU Go 10 级",
  },
];

export const DEFAULT_DIFFICULTY: Difficulty = "normal";

export function difficultyOption(difficulty: Difficulty): DifficultyOption {
  return (
    DIFFICULTY_OPTIONS.find((option) => option.id === difficulty) ?? DIFFICULTY_OPTIONS[1]
  );
}
