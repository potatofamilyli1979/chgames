import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createGame, declareWin, isMatchOver } from "../src/core/game";
import type { GameState } from "../src/core/types";
import { ResumeModal, ResultModal, SettingsModal } from "../src/ui/Modals";
import { PlayerChip } from "../src/ui/PlayerChip";

const HAND = [
  "1m",
  "2m",
  "4m",
  "5m",
  "6m",
  "7m",
  "8m",
  "9m",
  "5p",
  "5p",
  "7s",
  "7s",
  "7s",
  "3m",
];

function winningState(lowScoreSeat?: number): GameState {
  let state = createGame({ seed: 2, humanSeat: 0 });
  state.players[0].hand = HAND;
  state.drawnTile = "3m";
  state.current = 0;
  state.phase = "discard";
  state.pending = null;
  state.drawInfo = {
    source: "normal",
    kongReplacement: false,
    lastTile: false,
    flowersReplaced: 0,
  };
  state.players[0].flowers = ["1f", "2f"];
  if (lowScoreSeat !== undefined) state.players[lowScoreSeat].score = 1;
  return declareWin(state, 0);
}

describe("牌桌弹窗渲染", () => {
  it("续玩弹窗提供继续与新开", () => {
    const state = createGame({ seed: 1, humanSeat: 0 });
    const html = renderToStaticMarkup(
      <ResumeModal state={state} onResume={() => {}} onNewGame={() => {}} />,
    );
    expect(html).toContain("发现未完成的对局");
    expect(html).toContain("继续上一局");
    expect(html).toContain("新开一局");
    expect(html).toContain("圈风东");
  });

  it("设置弹窗把背景音乐和音效作为两个独立开关", () => {
    const html = renderToStaticMarkup(
      <SettingsModal
        difficulty="hard"
        audioSettings={{ bgm: true, sfx: false, voice: true }}
        onDifficultyChange={() => {}}
        onToggleBgm={() => {}}
        onToggleSfx={() => {}}
        onToggleVoice={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain("电脑难度");
    expect(html).toContain("困难");
    expect(html).toContain("背景音乐");
    expect(html).toContain("牌桌音效");
    expect(html).toContain("人声播报");
    expect(html).toContain('data-audio="bgm-setting"');
    expect(html).toContain('data-audio="sfx-setting"');
    expect(html).toContain('data-audio="voice-setting"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-checked="false"');
  });

  it("和牌结算弹窗显示手牌、番种、起和番、花牌和分数", () => {
    const state = winningState();
    expect(state.result?.kind).toBe("win");
    const html = renderToStaticMarkup(
      <ResultModal state={state} onNext={() => {}} onReset={() => {}} />,
    );
    expect(html).toContain("自摸");
    expect(html).toContain("番种明细");
    expect(html).toContain("起和番（不含花牌）");
    expect(html).toContain("总分（含花牌）");
    expect(html).toContain("花牌");
    expect(html).toContain("清龙");
    expect(html).toContain("再来一局");
    expect(html).toContain("重置比分");
    expect(html).toContain("本局");
    expect(html).toContain("累计");
  });

  it("有人输光的结算弹窗标记整局结束，只提供重新开一场", () => {
    const state = winningState(1);
    expect(isMatchOver(state)).toBe(true);
    const html = renderToStaticMarkup(
      <ResultModal state={state} onNext={() => {}} onReset={() => {}} />,
    );
    expect(html).toContain("整局结束");
    expect(html).toContain("已输光");
    expect(html).toContain("每人起手 1000 分");
    expect(html).toContain('data-action="reset-match"');
    expect(html).not.toContain('data-action="next-hand"');
    expect(html).toContain("整局已结束；再来一局会重新从每人 1000 分开始");
  });

  it("人类名牌只在自己摸牌时显示刚摸", () => {
    const state = createGame({ seed: 9, humanSeat: 0 });
    state.phase = "discard";
    state.pending = null;
    state.current = 1;
    state.drawnTile = "6z";
    const otherDraw = renderToStaticMarkup(
      <PlayerChip state={state} seat={0} position="bottom" />,
    );
    expect(otherDraw).not.toContain("刚摸");
    state.current = 0;
    state.drawnTile = "3m";
    const ownDraw = renderToStaticMarkup(
      <PlayerChip state={state} seat={0} position="bottom" />,
    );
    expect(ownDraw).toContain("刚摸 三万");
  });
});
