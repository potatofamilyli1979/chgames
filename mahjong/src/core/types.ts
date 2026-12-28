import type { TileId } from "./tiles";
import type { CharacterId } from "../characters";

export type Seat = 0 | 1 | 2 | 3;
export type Wind = 0 | 1 | 2 | 3;
export type Difficulty = "easy" | "normal" | "hard";
export type Phase = "discard" | "claim" | "ended";
export type MeldKind = "chi" | "peng" | "gang";
export type GangKind = "concealed" | "exposed" | "added";
export type WinKind = "self-draw" | "ron" | "robbed-kong";

export interface Meld {
  id: number;
  kind: MeldKind;
  tiles: TileId[];
  from: Seat | null;
  gangKind?: GangKind;
  claimedTile?: TileId;
}

export interface PlayerState {
  seat: Seat;
  name: string;
  isHuman: boolean;
  /** 复用的水浒人物 id；旧存档没有该字段时在加载时补齐。 */
  characterId?: CharacterId;
  hand: TileId[];
  melds: Meld[];
  discards: TileId[];
  flowers: TileId[];
  score: number;
}

export interface FanEntry {
  name: string;
  fan: number;
  count: number;
}

export interface FanEvaluation {
  /** 牌型本身是否可以和（面子/七对/十三幺等），不一定达到起和番。 */
  shapeValid: boolean;
  /** 是否达到本规则的最低起和番。 */
  canWin: boolean;
  totalFan: number;
  /** 不含花牌的番数，用于 8 番起和判断。 */
  nonFlowerFan: number;
  flowerCount: number;
  fans: FanEntry[];
}

export interface WinFlags {
  selfDraw: boolean;
  /** 最后一张牌（妙手回春 / 海底捞月）。 */
  lastTile: boolean;
  /** 和绝张：所和牌是最后一张。 */
  lastCopy: boolean;
  /** 杠上开花。 */
  kongReplacement: boolean;
  /** 抢杠和。 */
  robbedKong: boolean;
}

export interface WinScoreInput {
  concealed: TileId[];
  winningTile: TileId;
  melds: Meld[];
  flowers: TileId[];
  seatWind: Wind;
  roundWind: Wind;
  flags: WinFlags;
}

export interface RuleSet {
  id: string;
  label: string;
  description: string;
  tiles: TileId[];
  minFan: number;
  flowersCountTowardMinimum: boolean;
  evaluateWin(input: WinScoreInput): FanEvaluation;
}

export type ClaimOption =
  | { type: "peng"; label: string }
  | { type: "gang"; label: string }
  | { type: "chi"; tiles: TileId[]; label: string };

export type HumanAction =
  | { type: "hu" }
  | { type: "pass" }
  | { type: "peng" }
  | { type: "gang" }
  | { type: "chi"; tiles: TileId[] };

export interface AiClaim {
  seat: Seat;
  action: "peng" | "gang" | "chi";
  tiles?: TileId[];
  priority: number;
  distance: number;
}

export interface PendingHuman {
  /** 普通出牌响应或补杠被抢。 */
  kind: "discard" | "robbed-kong";
  fromSeat: Seat;
  tile: TileId;
  lastTile: boolean;
  canHu: boolean;
  /** 非胡的鸣牌选项（只含能压过 AI 意向的选项）。 */
  options: ClaimOption[];
  /** 若玩家过胡/过，按截和顺序可能和牌的 AI。 */
  aiHuSeats: Seat[];
  /** AI 方最强的非胡鸣牌意向。 */
  aiClaim: AiClaim | null;
  /** 抢杠和时，被抢的那组碰牌。 */
  meldId?: number;
}

export interface LogEntry {
  id: number;
  text: string;
  tone?: "normal" | "action" | "win";
}

export interface DrawInfo {
  source: "deal" | "normal" | "kong";
  kongReplacement: boolean;
  lastTile: boolean;
  flowersReplaced: number;
}

export interface OpeningRoll {
  dice: [number, number];
  total: number;
  /** 骰子总点数从庄家起数后确定的起牌座位。 */
  startSeat: Seat;
}

export interface SelfKongOption {
  type: "concealed" | "added";
  tile: TileId;
  label: string;
  meldId?: number;
}

export interface ResultSnapshot {
  /** 未包含副露的立牌；点炮时不含和牌张。 */
  hand: TileId[];
  winningTile: TileId | null;
  melds: Meld[];
  flowers: TileId[];
}

export interface GameResult {
  kind: "win" | "draw";
  winner: Seat | null;
  fromSeat: Seat | null;
  winKind: WinKind | null;
  evaluation: FanEvaluation | null;
  /** 本局分数变化（四个座位）。 */
  deltas: number[];
  /** 本局结束后的累计分。 */
  scores: number[];
  reason: string;
  snapshot: ResultSnapshot | null;
}

export interface GameState {
  version: 1;
  ruleSetId: string;
  seed: number;
  rngState: number;
  wall: TileId[];
  players: PlayerState[];
  dealer: Seat;
  roundWind: Wind;
  current: Seat;
  phase: Phase;
  /** 当前玩家本回合摸到的牌；吃/碰后为 null。 */
  drawnTile: TileId | null;
  drawInfo: DrawInfo | null;
  opening?: OpeningRoll;
  pending: PendingHuman | null;
  lastDiscard: { seat: Seat; tile: TileId } | null;
  handNumber: number;
  nextMeldId: number;
  nextLogId: number;
  log: LogEntry[];
  lastAction: string;
  result: GameResult | null;
  difficulty: Difficulty;
}
