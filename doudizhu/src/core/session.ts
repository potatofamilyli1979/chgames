import type { Settlement } from "./engine";

export const PLAYER_COUNT = 3;
export const INITIAL_BALANCE = 200;

export interface SessionState {
  /** 三名玩家当前的积分，初始每人 200。 */
  balances: [number, number, number];
  /** 每名玩家赢下的局数。 */
  wins: [number, number, number];
  /** 每名玩家输掉的局数。 */
  losses: [number, number, number];
  /** 已结算的局数。 */
  rounds: number;
  /** 是否有玩家积分归零 / 为负。 */
  ended: boolean;
}

export function createSession(): SessionState {
  return {
    balances: [INITIAL_BALANCE, INITIAL_BALANCE, INITIAL_BALANCE],
    wins: [0, 0, 0],
    losses: [0, 0, 0],
    rounds: 0,
    ended: false,
  };
}

/** 返回积分已经输光的玩家。 */
export function bustedPlayers(session: SessionState): number[] {
  const busted: number[] = [];
  for (let player = 0; player < PLAYER_COUNT; player++) {
    if (session.balances[player]! <= 0) busted.push(player);
  }
  return busted;
}

/**
 * 把一局的结果结算进牌局：更新积分、胜/负局数，并判断是否有人输光。
 *
 * 积分按规则原样增减（允许一局结束时某人为负数），不在这里做封顶；
 * 只要有人 <= 0，牌局就结束。
 */
export function settleRound(session: SessionState, settlement: Settlement): SessionState {
  if (session.ended) return session;

  const balances: [number, number, number] = [...session.balances] as [number, number, number];
  const wins: [number, number, number] = [...session.wins] as [number, number, number];
  const losses: [number, number, number] = [...session.losses] as [number, number, number];

  for (let player = 0; player < PLAYER_COUNT; player++) {
    const delta = settlement.deltas[player]!;
    balances[player] = balances[player]! + delta;
    if (delta > 0) wins[player]++;
    else if (delta < 0) losses[player]++;
  }

  return {
    balances,
    wins,
    losses,
    rounds: session.rounds + 1,
    ended: balances.some((balance) => balance <= 0),
  };
}
