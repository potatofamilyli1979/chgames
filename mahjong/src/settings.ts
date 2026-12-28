import type { Difficulty } from "./core/types";

export const DIFFICULTY_KEY = "mahjong:difficulty:v1";

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storageOrNull(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const DIFFICULTY_OPTIONS: Array<{
  value: Difficulty;
  label: string;
  hint: string;
}> = [
  { value: "easy", label: "简单", hint: "更常打散，会偶尔放水" },
  { value: "normal", label: "普通", hint: "按向听数出牌，会吃碰杠胡" },
  { value: "hard", label: "困难", hint: "稳定选择最优向听，积极鸣牌" },
];

export function isDifficulty(value: unknown): value is Difficulty {
  return value === "easy" || value === "normal" || value === "hard";
}

export function loadDifficulty(
  storage: StorageLike | null = storageOrNull(),
): Difficulty {
  if (!storage) return "normal";
  try {
    const raw = storage.getItem(DIFFICULTY_KEY);
    if (!raw) return "normal";
    const parsed: unknown = JSON.parse(raw);
    return isDifficulty(parsed) ? parsed : "normal";
  } catch {
    return "normal";
  }
}

export function saveDifficulty(
  difficulty: Difficulty,
  storage: StorageLike | null = storageOrNull(),
): void {
  try {
    storage?.setItem(DIFFICULTY_KEY, JSON.stringify(difficulty));
  } catch {
    /* ignore */
  }
}
