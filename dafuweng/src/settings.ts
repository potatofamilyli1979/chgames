import type { Difficulty } from "./core/types";

export const DIFFICULTY_KEY = "dafuweng:difficulty:v1";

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
  { value: "easy", label: "简单", hint: "电脑买地较保守，仍会持续升级，留足现银" },
  { value: "normal", label: "普通", hint: "电脑按街坊组合与现金余量稳健经营" },
  { value: "hard", label: "困难", hint: "电脑积极抢地、集齐一坊并逐级升级" },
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
