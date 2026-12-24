import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type GameState, applyAction } from "../src/core/engine";
import { type SessionState, createSession, settleRound } from "../src/core/session";
import { ResultOverlay } from "../src/ui/ResultOverlay";
import { cardsOfRanks as c, customPlayingState } from "./helpers";

const NAMES = ["你", "宋江", "扈三娘"] as const;

function finishedGame(): GameState {
  let state = customPlayingState({
    hands: [c(0), c(1, 2), c(3, 4)],
    highestBid: 1,
  });
  state = applyAction(state, { type: "play", cards: c(0) });
  expect(state.phase).toBe("finished");
  return state;
}

function renderOverlay(session: SessionState): string {
  return renderToStaticMarkup(
    createElement(ResultOverlay, {
      game: finishedGame(),
      session,
      human: 0,
      names: NAMES,
      onNextRound: () => {},
      onRestart: () => {},
    }),
  );
}

describe("结算弹窗", () => {
  it("结算弹窗显示本局结果、积分、战绩和下一局", () => {
    const game = finishedGame();
    const session = settleRound(createSession(), game.settlement!);
    const html = renderOverlay(session);
    expect(html).toContain("第 1 局结算");
    expect(html).toContain("你赢了");
    expect(html).toContain("积分");
    expect(html).toContain("战绩");
    expect(html).toContain("下一局");
    expect(html).toContain("重新开局");
    expect(html).toContain("1胜 0负");
    expect(html).toContain("204");
    expect(html).not.toContain("牌局结束");
    expect(html).toContain("result-medal");
    expect(html).toContain("春天 ×2");
    expect(html).toContain("result-remaining--left");
    expect(html).toContain("result-remaining--right");
    expect(html).toContain("扈三娘 的剩余手牌");
    expect(html).toContain("宋江 的剩余手牌");
    expect(html).toContain("剩 2 张");
    expect(html).toContain("card-face");
  });

  it("有人输光后显示牌局结束和重新开局，不显示下一局", () => {
    const ended: SessionState = {
      balances: [0, 300, 300],
      wins: [0, 1, 1],
      losses: [1, 0, 0],
      rounds: 1,
      ended: true,
    };
    const html = renderOverlay(ended);
    expect(html).toContain("最终结算 · 共 1 局");
    expect(html).toContain("牌局结束");
    expect(html).toContain("你 输光了");
    expect(html).toContain("重新开局");
    expect(html).not.toContain("下一局");
    expect(html).toContain("0胜 1负");
  });

  it("人类输牌时不显示胜利奖章", () => {
    let state = customPlayingState({
      hands: [c(0, 1), c(2), c(3)],
      currentPlayer: 1,
    });
    state = applyAction(state, { type: "play", cards: c(2) });
    expect(state.winner).toBe("farmers");
    const html = renderToStaticMarkup(
      createElement(ResultOverlay, {
        game: state,
        session: settleRound(createSession(), state.settlement!),
        human: 0,
        names: NAMES,
        onNextRound: () => {},
        onRestart: () => {},
      }),
    );
    expect(html).toContain("你输了");
    expect(html).not.toContain("result-medal");
    expect(html).toContain("result-remaining--left");
    expect(html).toContain("result-remaining--right");
    expect(html).toContain("已出完");
    expect(html).toContain("剩 1 张");
  });
});
