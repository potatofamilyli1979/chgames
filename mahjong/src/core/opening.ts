import { nextRandom } from "./rng";
import type { OpeningRoll, Seat } from "./types";

function asSeat(value: number): Seat {
  return (((value % 4) + 4) % 4) as Seat;
}

/** 用同一局种子掷两枚骰子；点数之和从庄家起数决定起牌座位。 */
export function rollOpening(seed: number, dealer: Seat): OpeningRoll {
  const diceA = 1 + Math.floor(nextRandom((seed ^ 0x9e3779b1) >>> 0).value * 6);
  const diceB = 1 + Math.floor(nextRandom((seed ^ 0x85ebca77) >>> 0).value * 6);
  const total = diceA + diceB;
  return {
    dice: [diceA, diceB],
    total,
    startSeat: asSeat(dealer + ((total - 1) % 4)),
  };
}

/**
 * 实际发牌与开局动画共用的座位顺序：从起牌座位开始逆时针每家一张，
 * 共 13 轮（52 张），最后庄家再摸一张，合计 53 张。
 */
export function openingDealOrder(opening: OpeningRoll, dealer: Seat): Seat[] {
  const order: Seat[] = [];
  for (let round = 0; round < 13; round += 1) {
    for (let offset = 0; offset < 4; offset += 1) {
      order.push(asSeat(opening.startSeat + offset));
    }
  }
  order.push(dealer);
  return order;
}
