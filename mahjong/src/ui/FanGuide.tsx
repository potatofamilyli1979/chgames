import { useEffect, useMemo, useRef, useState } from "react";
import { windName } from "../core/tiles";
import type { TileId } from "../core/tiles";
import { FAN_GUIDE, type FanGuideEntry, type FanGuideMeld } from "./fanGuide";
import { TileVisual } from "./TileFace";

const SCORE_GROUPS = [88, 64, 48, 32, 24, 16, 12, 8, 6, 4, 2, 1];

function meldLabel(meld: FanGuideMeld): string {
  if (meld.kind === "chi") return "吃";
  if (meld.kind === "peng") return "碰";
  return meld.gangKind === "concealed" ? "暗杠" : "明杠";
}

function conditionTags(entry: FanGuideEntry): string[] {
  const { flags, flowers, roundWind, seatWind } = entry.example;
  const tags = [flags.selfDraw ? "自摸" : "点和"];
  if (flags.lastTile) tags.push("最后一张");
  // 抢杠和本身排除和绝张，避免把“第 4 张”误解成另计一番。
  if (flags.lastCopy && !flags.robbedKong) tags.push("第 4 张");
  if (flags.kongReplacement) tags.push("杠后补牌");
  if (flags.robbedKong) tags.push("抢杠");
  if (entry.id === 60 || entry.id === 61) {
    tags.push(`圈风${windName(roundWind)}`);
    tags.push(`门风${windName(seatWind)}`);
  }
  if (flowers.length > 0) tags.push(`花牌 ${flowers.length} 张`);
  return tags;
}

function Tiles({
  tiles,
  winningIndex,
}: {
  tiles: TileId[];
  winningIndex?: number;
}) {
  return (
    <span className="mj-fanbook__tiles">
      {tiles.map((tile, index) => {
        const winning = index === winningIndex;
        return (
          <span className="mj-fanbook__tile-wrap" key={`${tile}-${index}`}>
            <TileVisual tile={tile} className={winning ? "is-fan-win" : ""} />
            {winning && (
              <span className="mj-fanbook__win-mark" aria-hidden="true">
                和
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function FanCard({ entry }: { entry: FanGuideEntry }) {
  const { example } = entry;
  return (
    <article
      className="mj-fanbook__card"
      data-fan-id={entry.id}
      data-fan-name={entry.name}
    >
      <div className="mj-fanbook__card-head">
        <h3>{entry.name}</h3>
        <span className="mj-fanbook__score-badge">{entry.fan} 番</span>
      </div>
      <p className="mj-fanbook__desc">{entry.description}</p>
      <div className="mj-fanbook__example" aria-label={`${entry.name}示例牌型`}>
        <div className="mj-fanbook__conditions">
          <span className="mj-fanbook__conditions-label">条件</span>
          {conditionTags(entry).map((tag) => (
            <span className="mj-fanbook__tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
        {example.melds.length > 0 && (
          <div className="mj-fanbook__examples">
            {example.melds.map((meld, index) => (
              <div className="mj-fanbook__group" key={index}>
                <span className="mj-fanbook__group-label">{meldLabel(meld)}</span>
                <Tiles tiles={meld.tiles} />
              </div>
            ))}
          </div>
        )}
        <div className="mj-fanbook__group">
          <span className="mj-fanbook__group-label">手牌</span>
          <Tiles
            tiles={example.concealed}
            winningIndex={example.concealed.length - 1}
          />
        </div>
        {example.flowers.length > 0 && (
          <div className="mj-fanbook__group">
            <span className="mj-fanbook__group-label">花牌</span>
            <Tiles tiles={example.flowers} />
          </div>
        )}
      </div>
    </article>
  );
}

export function FanGuide({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);
  const normalized = query.trim().toLowerCase();

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const matches = useMemo(() => {
    if (!normalized) return FAN_GUIDE;
    return FAN_GUIDE.filter((entry) =>
      [entry.name, entry.description, `${entry.fan}番`].some((text) =>
        text.toLowerCase().includes(normalized),
      ),
    );
  }, [normalized]);

  const groups = useMemo(
    () =>
      SCORE_GROUPS.map((score) => ({
        score,
        entries: matches.filter((entry) => entry.fan === score),
      })).filter((group) => group.entries.length > 0),
    [matches],
  );

  return (
    <div
      className="mj-fanbook"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fan-guide-title"
      data-testid="fan-guide"
    >
      <div className="mj-fanbook__inner">
        <header className="mj-fanbook__header">
          <div>
            <p className="mj-eyebrow">八番起和 · 花牌不计起和</p>
            <h2 id="fan-guide-title">番种图鉴</h2>
            <p className="mj-fanbook__lead">
              共 81 种官方番种。示例牌型可能同时计其他番种，实际计分按 MCR 排除规则。
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="mj-btn mj-btn--small"
            onClick={onClose}
            data-action="close-fan-guide"
          >
            关闭
          </button>
        </header>
        <div className="mj-fanbook__tools">
          <input
            type="search"
            className="mj-fanbook__search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索番种名称或说明"
            aria-label="搜索番种名称或说明"
          />
          <span className="mj-fanbook__count" aria-live="polite">
            显示 {matches.length} / {FAN_GUIDE.length} 种
          </span>
        </div>
        <div className="mj-fanbook__scroll">
          {groups.length === 0 ? (
            <p className="mj-fanbook__empty">没有找到匹配的番种。</p>
          ) : (
            groups.map((group) => (
              <section
                className="mj-fanbook__score-group"
                key={group.score}
                aria-labelledby={`fan-score-${group.score}`}
              >
                <div className="mj-fanbook__score-head">
                  <h3 id={`fan-score-${group.score}`}>{group.score} 番</h3>
                  <span>{group.entries.length} 种</span>
                </div>
                <div className="mj-fanbook__grid">
                  {group.entries.map((entry) => (
                    <FanCard entry={entry} key={entry.id} />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
