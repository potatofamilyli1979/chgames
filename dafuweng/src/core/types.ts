import type { CharacterId } from "../characters";

export type Seat = 0 | 1 | 2 | 3;
export type Difficulty = "easy" | "normal" | "hard";
export type Direction =
  | "down"
  | "down-right"
  | "right"
  | "up-right"
  | "up"
  | "up-left"
  | "left"
  | "down-left";
export type SoundName = "dice" | "buy" | "rent" | "card" | "win";
export type GodId = "caishen" | "shuaishen" | "lucky";

export type Gods = Record<GodId, number>;

export type Phase =
  | "await-roll"
  | "await-buy"
  | "await-upgrade"
  | "await-card"
  | "await-end"
  | "ended";

export interface PlayerState {
  seat: Seat;
  name: string;
  characterId: CharacterId;
  isHuman: boolean;
  cash: number;
  /** 当前所在格（0–47）。 */
  position: number;
  /** 还需服刑的回合数；0 表示自由。 */
  jailTurns: number;
  /** 财神/衰神/幸运星剩余回合数（0 表示未携带）。 */
  gods: Gods;
  bankrupt: boolean;
}

export interface PropertyState {
  owner: Seat;
  /** 1–4：初置、修缮、楼阁、名楼。 */
  level: number;
}

export interface LogEntry {
  id: number;
  text: string;
  tone?: "normal" | "good" | "money" | "danger";
  sound?: SoundName;
}

export interface PendingCard {
  cardId: string;
  /** 城坊/天灾事件指向的城市；财神等通用卡为 null。 */
  cityId: string | null;
  cityName: string;
  title: string;
  text: string;
  result: string;
}

export interface DiceRoll {
  id: number;
  seat: Seat;
  dice: [number, number];
  total: number;
  from: number;
  to: number;
  /** 从起点之后依次经过的格子，用于逐格动画。 */
  path: number[];
}

export interface GameResult {
  kind: "bankruptcy";
  winner: Seat;
  reason: string;
  ranking: Array<{
    seat: Seat;
    cash: number;
    netWorth: number;
    properties: number;
  }>;
}

export interface GameState {
  version: 2;
  seed: number;
  rngState: number;
  difficulty: Difficulty;
  /** 网页/桌面正常对局恒为 0；全 AI 模拟与测试可为 null。 */
  humanSeat: Seat | null;
  players: PlayerState[];
  current: Seat;
  round: number;
  /** 已经获得掷骰机会的回合数（含跳过监狱的回合情况外的有效回合）。 */
  turn: number;
  phase: Phase;
  /** 等待玩家决定购买或本次升级的地产格；每次停留只处理一个动作。 */
  pendingTile: number | null;
  pendingCard: PendingCard | null;
  /** 城坊事件牌堆（顶部在数组末尾）。 */
  eventDeck: string[];
  eventDiscard: string[];
  /** 以地产格 index 为键。 */
  ownership: Record<string, PropertyState>;
  lastRoll: DiceRoll | null;
  log: LogEntry[];
  result: GameResult | null;
  nextLogId: number;
  nextRollId: number;
}
