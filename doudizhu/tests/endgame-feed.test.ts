import { describe, expect, it } from "vitest";
import { choosePlay } from "../src/bot/bot";
import { getObservation } from "../src/core/engine";
import { parsePattern } from "../src/core/pattern";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

function farmerState(aiSeat: 1 | 2) {
  const hands: [number[], number[], number[]] =
    aiSeat === 1
      ? [c(8, 9, 10, 11, 12, 13), c(3, 4, 5, 5, 6, 7), c(11)]
      : [c(8, 9, 10, 11, 12, 13), c(11), c(3, 4, 5, 5, 6, 7)];
  return customPlayingState({
    hands,
    landlord: 0,
    currentPlayer: aiSeat,
  });
}

describe("最后阶段送一张牌队友", () => {
  it("自己拿到牌权、队友只剩一张时，先出手里最小的单牌", () => {
    for (const aiSeat of [1, 2] as const) {
      for (const search of [false, true]) {
        const state = farmerState(aiSeat);
        const action = choosePlay(
          getObservation(state, aiSeat),
          search ? {} : { search: false },
        );
        expect(action.type).toBe("play");
        if (action.type === "play") {
          const pattern = parsePattern(action.cards)!;
          expect(pattern.type).toBe("single");
          // 手牌 6、7、8、8、9、10 中最小的是 6（mainRank 3）。
          expect(pattern.mainRank).toBe(3);
        }
      }
    }
  });
});
