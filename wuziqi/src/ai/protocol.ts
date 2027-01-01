import { vertexToEngine, type EnginePoint } from "../core/coords";
import type { Color, GameState } from "../core/types";
import type { DifficultyOption } from "./difficulty";

/** 一轮 AI 请求的完整 Rapfi 命令序列（不含引擎内部的既有走子历史）。 */
export function buildRapfiCommands(state: GameState, settings: DifficultyOption): string[] {
  if (state.phase !== "playing") throw new Error("对局已结束，不能再请求电脑落子");
  // 引擎执当前行棋方；BOARD 的第三列是相对颜色（1=引擎自己，2=对手）。
  const aiColor: Color = state.turn;
  const commands = [
    "INFO RULE 0",
    `START ${state.size}`,
    `INFO TIMEOUT_TURN ${settings.timeMs}`,
    `INFO STRENGTH ${settings.strength}`,
    `INFO MAX_DEPTH ${settings.maxDepth}`,
    `INFO MAX_NODE ${settings.maxNode}`,
    `INFO CAUTION_FACTOR ${settings.caution}`,
    "INFO SHOW_DETAIL 0",
  ];
  if (state.moves.length === 0) {
    commands.push("BEGIN");
    return commands;
  }
  const lines = ["BOARD"];
  for (const move of state.moves) {
    const point = vertexToEngine(move.vertex, state.size);
    lines.push(`${point.x},${point.y},${move.color === aiColor ? 1 : 2}`);
  }
  lines.push("DONE");
  commands.push(lines.join("\n"));
  return commands;
}

/** 引擎输出里的 ERROR 行；没有错误返回 null。 */
export function engineOutputError(lines: readonly string[]): string | null {
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^ERROR\b/i.test(trimmed)) return trimmed;
  }
  return null;
}

/** 从 Rapfi 的输出中取最后一条 `x,y` 落点；MESSAGE/诊断行不会被误认。 */
export function parseEngineMove(lines: readonly string[]): EnginePoint | null {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = /^(\d+),(\d+)$/.exec(lines[i].trim());
    if (match) {
      return { x: Number(match[1]), y: Number(match[2]) };
    }
  }
  return null;
}
