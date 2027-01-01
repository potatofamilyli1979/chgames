/** 黑 1、白 2、空 0。 */
export type Color = 1 | 2;
export type Stone = 0 | 1 | 2;
export type Phase = "playing" | "scoring" | "ended";
export type BoardSize = 9 | 13 | 19;

export const BLACK: Color = 1;
export const WHITE: Color = 2;
export const EMPTY: Stone = 0;
export const BOARD_SIZES: readonly BoardSize[] = [9, 13, 19];
export const DEFAULT_BOARD_SIZE: BoardSize = 19;
/** 中国规则常用贴目 7.5 目，9/13/19 路统一使用，避免和棋。 */
export const DEFAULT_KOMI = 7.5;

export type MoveKind = "move" | "pass" | "resign";

export interface MoveRecord {
  color: Color;
  /** 落点编号；停一手、认输为 null。 */
  vertex: number | null;
  /** 这一手提掉的对方面子编号。 */
  captured: readonly number[];
  kind: MoveKind;
}

export interface GameResult {
  winner: Color | null;
  method: "area" | "resign";
  blackScore: number;
  whiteScore: number;
  /** 黑减白，正数黑胜。 */
  margin: number;
  blackArea: number;
  whiteArea: number;
  blackTerritory: number;
  whiteTerritory: number;
  komi: number;
}

export interface GameSnapshot {
  size: BoardSize;
  komi: number;
  board: readonly Stone[];
  turn: Color;
  /** 各方提掉对方子的累计数。 */
  captures: { black: number; white: number };
  /** 最后一手落点；停一手后为 null。 */
  lastMove: number | null;
  passStreak: number;
  phase: Phase;
  moves: readonly MoveRecord[];
  /** 曾经出现过的盘面（只记录落子后的盘面，停一手不新增），用于全局同形（超级劫）判定。 */
  positions: readonly string[];
  /** 数目阶段被双方/玩家标记为死子的编号。 */
  deadStones: readonly number[];
  result: GameResult | null;
}

export interface GameState extends GameSnapshot {
  /** 悔棋链；每项是走这一步之前的完整快照（不含 past）。 */
  past: readonly GameSnapshot[];
}

export interface ScoreEstimate {
  blackStones: number;
  whiteStones: number;
  blackTerritory: number;
  whiteTerritory: number;
  neutral: number;
  blackArea: number;
  whiteArea: number;
  blackScore: number;
  whiteScore: number;
  margin: number;
  winner: Color | null;
  komi: number;
  /** 每个交叉点的地域归属：0 中立/有活子，1 黑地，2 白地。 */
  territory: readonly number[];
}
