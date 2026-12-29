import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import constants from "gb-mahjong-js/lib/core/constants.js";
import { scoreMcr } from "../src/core/mcr";
import type { Meld, WinScoreInput } from "../src/core/types";
import { FanGuide } from "../src/ui/FanGuide";
import { FAN_GUIDE } from "../src/ui/fanGuide";
import { FAN_DESCRIPTIONS } from "../src/ui/fanGuideDescriptions";

describe("番种图鉴", () => {
  it("覆盖 81 个官方番种，名称、分值和说明完整", () => {
    expect(FAN_GUIDE).toHaveLength(81);
    expect(FAN_GUIDE.map((entry) => entry.id)).toEqual(
      Array.from({ length: 81 }, (_, index) => index + 1),
    );
    for (const entry of FAN_GUIDE) {
      expect(entry.name).toBe(constants.FAN_NAME[entry.id]);
      expect(entry.fan).toBe(constants.FAN_SCORE[entry.id]);
      expect(entry.description).toBe(FAN_DESCRIPTIONS[entry.id]);
      expect(entry.description.length).toBeGreaterThan(5);
    }
  });

  it("每个示例牌型都能实际计出对应的番种", () => {
    for (const entry of FAN_GUIDE) {
      const example = entry.example;
      expect(example.concealed).toContain(example.winningTile);
      expect(example.concealed[example.concealed.length - 1]).toBe(example.winningTile);
      const melds: Meld[] = example.melds.map((meld, index) => ({
        id: index + 1,
        kind: meld.kind,
        tiles: meld.tiles,
        from: null,
        gangKind: meld.gangKind,
      }));
      const input: WinScoreInput = {
        concealed: example.concealed,
        winningTile: example.winningTile,
        melds,
        flowers: example.flowers,
        seatWind: example.seatWind,
        roundWind: example.roundWind,
        flags: example.flags,
      };
      const evaluation = scoreMcr(input);
      expect(evaluation.shapeValid, entry.name).toBe(true);
      expect(evaluation.fans.some((fan) => fan.name === entry.name), entry.name).toBe(true);
    }
  });

  it("渲染 81 张卡片、示例牌图和搜索入口", () => {
    const html = renderToStaticMarkup(<FanGuide onClose={() => {}} />);
    expect(html).toContain('data-testid="fan-guide"');
    expect(html).toContain("番种图鉴");
    expect(html).toContain("搜索番种名称或说明");
    expect(html).toContain("大四喜");
    expect(html).toContain("花牌");
    expect((html.match(/data-fan-id=/g) ?? []).length).toBe(81);
    expect((html.match(/class="mj-tile-art"/g) ?? []).length).toBeGreaterThan(500);
    expect(html).toContain("条件");
    expect(html).toContain("自摸");
  });
});
