import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CITIES } from "../src/core/board";
import { createGame } from "../src/core/game";
import { ActionBar } from "../src/ui/ActionBar";
import { CharacterSelect } from "../src/ui/CharacterSelect";
import { CityPanel } from "../src/ui/CityPanel";
import { CityScene } from "../src/ui/CityScene";
import { IsoBoard } from "../src/ui/IsoBoard";
import { CardDialog } from "../src/ui/Modals";
import { initialDirections } from "../src/ui/sprites";
import { activeFocusPoint, siteWorld, tileAtWorld, tileWorld } from "../src/ui/isoRenderer";

const noop = () => {};

describe("界面组件服务端渲染", () => {
  it("角色选择展示 6 位角色、3 位对手与开始按钮", () => {
    const markup = renderToStaticMarkup(
      <CharacterSelect
        selected="songjiang"
        opponents={["likui", "wusong", "sunerniang"]}
        difficulty="normal"
        savedGame={null}
        onSelect={noop}
        onReroll={noop}
        onDifficultyChange={noop}
        onStart={noop}
        onOpenSettings={noop}
        onPlayIntro={noop}
        onResumeSaved={noop}
      />,
    );
    expect((markup.match(/data-character=/g) ?? []).length).toBe(6);
    expect((markup.match(/data-opponent=/g) ?? []).length).toBe(3);
    expect(markup).toContain('data-action="start-game"');
    expect(markup).toContain("开始对局");
    expect(markup).toContain("听开场白");
  });

  it("45° 等距棋盘渲染 Canvas、双骰与镜头控制", () => {
    const state = createGame({
      seed: 11,
      difficulty: "normal",
      humanSeat: 0,
      humanCharacterId: "songjiang",
    });
    const markup = renderToStaticMarkup(
      <IsoBoard
        state={state}
        inspectTile={0}
        onInspect={noop}
        visual={null}
        directions={initialDirections(state)}
        diceRolling={false}
      />,
    );
    expect(markup).toContain('<canvas');
    expect(markup).toContain('data-testid="board"');
    expect(markup).toContain('data-action="zoom-in"');
    expect(markup).toContain('data-action="zoom-out"');
    expect(markup).toContain('data-action="follow"');
    expect(markup).toContain('data-action="fit"');
    expect(markup).toContain("第一枚骰子尚未掷出");
    expect(markup).toContain("第二枚骰子尚未掷出");
    expect(markup).toContain("驿站");
    expect(markup).toContain("四角节点");
  });

  it("购买与升级时操作栏给出对应按钮", () => {
    const state = createGame({ seed: 3, humanSeat: 0 });
    const buyState = { ...state, phase: "await-buy" as const, pendingTile: 3 };
    const buyMarkup = renderToStaticMarkup(
      <ActionBar
        state={buyState}
        busy={false}
        onRoll={noop}
        onBuy={noop}
        onSkipBuy={noop}
        onUpgrade={noop}
        onEndTurn={noop}
        onDismissCard={noop}
      />,
    );
    expect(buyMarkup).toContain('data-action="buy"');
    expect(buyMarkup).toContain('data-action="skip-buy"');
    expect(buyMarkup).toContain("1,090");

    const rollMarkup = renderToStaticMarkup(
      <ActionBar
        state={state}
        busy={false}
        onRoll={noop}
        onBuy={noop}
        onSkipBuy={noop}
        onUpgrade={noop}
        onEndTurn={noop}
        onDismissCard={noop}
      />,
    );
    expect(rollMarkup).toContain('data-action="roll-dice"');
  });

  it("城市卡片与事件弹窗渲染地标、城市场景和操作按钮", () => {
    const state = createGame({ seed: 5, humanSeat: 0 });
    state.ownership["14"] = { owner: 0, level: 2 };
    const cityMarkup = renderToStaticMarkup(
      <CityPanel state={state} tileIndex={14} onOpenCity={noop} />,
    );
    expect(cityMarkup).toContain("大唐西市");
    expect(cityMarkup).toContain("长安");
    expect(cityMarkup).toContain("西市坊");
    expect(cityMarkup).toContain("丝路东端");
    expect(cityMarkup).toContain("长安详情");
    expect(cityMarkup).toContain("大唐西市");

    const cardMarkup = renderToStaticMarkup(
      <CardDialog
        card={{
          cardId: "changan-silk",
          cityId: "changan",
          cityName: "长安",
          title: "丝路驼铃",
          text: "丝路驼队自西市带来分红，驼铃刚过城门。",
          result: "获得 1,800 两",
        }}
        onDismiss={noop}
      />,
    );
    expect(cardMarkup).toContain("丝路驼铃");
    expect(cardMarkup).toContain("获得 1,800 两");
    expect(cardMarkup).toContain('data-action="dismiss-card-modal"');
  });

  it("八座城市画面都能生成合法 SVG 路径", () => {
    for (const city of CITIES) {
      const markup = renderToStaticMarkup(<CityScene cityId={city.id} />);
      expect(markup).toContain("<svg");
      expect(markup).toContain(city.name);
      expect(markup).not.toContain("NaN");
      expect(markup).not.toMatch(/d="[^"]*-width[^"]*"/);
    }
  });

  it("道路与路边地块都能点选回对应的格号", () => {
    for (let tile = 0; tile < 48; tile += 1) {
      const road = tileWorld(tile);
      const site = siteWorld(tile);
      expect(tileAtWorld(road.x, road.y)).toBe(tile);
      expect(tileAtWorld(site.x, site.y)).toBe(tile);
    }
  });

  it("角色行走与跟随镜头按步内进度插值", () => {
    const state = createGame({ seed: 7, humanSeat: 0 });
    state.current = 0;
    const from = tileWorld(1);
    const to = tileWorld(2);
    const visual = {
      seat: 0,
      position: 2,
      from: 1,
      direction: "down-right",
      walking: true,
      progress: 0.5,
    } as const;

    const middle = activeFocusPoint(state, visual);
    expect(middle.x).toBeCloseTo((from.x + to.x) / 2);
    expect(middle.y).toBeCloseTo((from.y + to.y) / 2 - 28);

    const start = activeFocusPoint(state, { ...visual, progress: 0 });
    expect(start.x).toBeCloseTo(from.x);
    expect(start.y).toBeCloseTo(from.y - 28);

    const end = activeFocusPoint(state, { ...visual, progress: 1 });
    expect(end.x).toBeCloseTo(to.x);
    expect(end.y).toBeCloseTo(to.y - 28);
  });
});
