/** 黑 1、白 2、空 0。 */
export type Color = 1 | 2;
export type Stone = 0 | 1 | 2;
export type Phase = "playing" | "ended";
export type ResultMethod = "five" | "resign" | "draw";

export const BLACK: Color = 1;
export const WHITE: Color = 2;
export const EMPTY: Stone = 0;
/** 标准五子棋盘 15×15。 */
export const BOARD_SIZE = 15;
/** 五子棋无禁手：横、竖、斜任意方向五子或以上连成一线即胜。 */
export const WIN_LENGTH = 5;

export interface MoveRecord {
  color: Color;
  vertex: number;
}

export interface GameResult {
  winner: Color | null;
  method: ResultMethod;
  /** 获胜时的整条连珠（5 子或更多），用于棋盘高亮；和棋/认输为空。 */
  winningLine: readonly number[];
}

export interface GameSnapshot {
  size: number;
  board: readonly Stone[];
  turn: Color;
  lastMove: number | null;
  moves: readonly MoveRecord[];
  phase: Phase;
  winningLine: readonly number[];
  /** 认输方；其余情况为 null。 */
  resignedBy: Color | null;
  result: GameResult | null;
}

export interface GameState extends GameSnapshot {
  /** 悔棋链；每项是走这一步之前的完整快照（不含 past）。 */
  past: readonly GameSnapshot[];
}
