import {
  ACTIVE_CITY,
  LEVEL_NAMES,
  MAX_LEVEL,
  TILE_BY_INDEX,
  WARD_BY_ID,
  rentForTile,
  upgradeCostFor,
} from "../core/board";
import { formatMoney } from "../core/game";
import type { GameState, PropertyState } from "../core/types";
import { CityScene } from "./CityScene";
import { seatColor } from "./theme";

function OwnerChip({
  state,
  property,
}: {
  state: GameState;
  property: PropertyState | undefined;
}) {
  if (!property) return <span className="dw-owner dw-owner--none">尚未售出</span>;
  const owner = state.players[property.owner];
  return (
    <span className="dw-owner" style={{ ["--owner-color" as string]: seatColor(property.owner) }}>
      <i />
      {owner.isHuman ? `你（${owner.name}）` : owner.name} · {property.level} 级
    </span>
  );
}

export function CityFullDetails({
  state,
  tileIndex,
}: {
  state: GameState;
  tileIndex: number;
}) {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile) return null;
  if (tile.kind !== "property" || !tile.cityId) {
    return (
      <div className="dw-city-full dw-city-full--corner">
        <div className="dw-city-full__corner-glyph">{tile.glyph}</div>
        <div>
          <p className="dw-eyebrow">四角节点</p>
          <h2>{tile.name}</h2>
          <p>{tile.description}</p>
        </div>
      </div>
    );
  }

  const city = ACTIVE_CITY;
  const landmark = city.landmarks.find((item) => item.id === tile.landmarkId);
  const ward = landmark ? WARD_BY_ID[landmark.wardId] : null;
  if (!landmark || !ward) return null;
  const property = state.ownership[String(tile.index)];
  const rent = property ? rentForTile(state.ownership, tile.index) : landmark.baseRent;
  const nextCost = property
    ? property.level >= MAX_LEVEL
      ? 0
      : upgradeCostFor(tile.index, property.level)
    : upgradeCostFor(tile.index, 1);

  return (
    <div className="dw-city-full" data-testid="city-detail">
      <div className="dw-city-full__scene">
        <CityScene cityId={city.id} />
        <div className="dw-city-full__scene-title">
          <span className="dw-eyebrow">
            {city.epithet} · {city.modern}
          </span>
          <h2>{city.name}</h2>
        </div>
      </div>

      <div className="dw-city-full__body">
        <div className="dw-city-full__landmark">
          <span className="dw-city-full__glyph" style={{ background: ward.color }}>
            {landmark.glyph}
          </span>
          <div>
            <p className="dw-eyebrow">
              第 {tile.index + 1} 格 · {ward.name}
            </p>
            <h3>{landmark.name}</h3>
            <p className="dw-city-full__feature">
              {landmark.feature}
              {landmark.major && <span className="dw-major-badge">名胜大盘</span>}
            </p>
          </div>
        </div>
        <p className="dw-city-full__desc">{landmark.description}</p>

        <div className="dw-stats">
          <div>
            <span>地价</span>
            <strong>{formatMoney(landmark.price)} 两</strong>
          </div>
          <div>
            <span>{property ? "当前租金" : "基础租金"}</span>
            <strong>{formatMoney(rent)} 两</strong>
          </div>
          <div>
            <span>{property ? "升级费用" : "初置升级"}</span>
            <strong>{nextCost > 0 ? `${formatMoney(nextCost)} 两` : "已成名楼"}</strong>
          </div>
        </div>

        <div className="dw-city-full__status">
          <OwnerChip state={state} property={property} />
          <span className="dw-city-full__rule">同坊四处地标集齐，过路费 ×2</span>
        </div>

        <div className="dw-landmark-list" aria-label={`${ward.name}四处地标`}>
          {ward.landmarks.map((item) => {
            const owned = state.ownership[String(item.tile)];
            return (
              <div
                key={item.id}
                className={`dw-landmark-row ${item.tile === tile.index ? "is-current" : ""}`}
              >
                <span className="dw-landmark-row__glyph" style={{ borderColor: ward.color }}>
                  {item.glyph}
                </span>
                <span className="dw-landmark-row__name">
                  {item.name}
                  {item.major && <em className="dw-landmark-row__major">名胜</em>}
                </span>
                <span className="dw-landmark-row__owner">
                  {owned
                    ? `${state.players[owned.owner].isHuman ? "你" : state.players[owned.owner].name} · ${
                        LEVEL_NAMES[owned.level - 1]
                      }`
                    : "待售"}
                </span>
              </div>
            );
          })}
        </div>

        <p className="dw-city-full__blurb">{city.blurb}</p>
        <dl className="dw-city-full__facts">
          <div>
            <dt>物产</dt>
            <dd>{city.specialty}</dd>
          </div>
          <div>
            <dt>节令</dt>
            <dd>{city.festival}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function CityPanel({
  state,
  tileIndex,
  onOpenCity,
}: {
  state: GameState;
  tileIndex: number;
  onOpenCity: (tileIndex: number) => void;
}) {
  const tile = TILE_BY_INDEX[tileIndex];
  if (!tile) return null;
  if (tile.kind !== "property" || !tile.cityId) {
    return (
      <aside className="dw-citypanel dw-citypanel--corner" data-testid="city-panel">
        <div className="dw-citypanel__corner">
          <span className="dw-citypanel__corner-glyph">{tile.glyph}</span>
          <div>
            <p className="dw-eyebrow">四角节点</p>
            <h2>{tile.name}</h2>
            <p>{tile.description}</p>
          </div>
        </div>
        <p className="dw-eyebrow dw-city-index__title">长安十一坊</p>
        <div className="dw-city-index" aria-label="长安十一坊">
          {ACTIVE_CITY.wards.map((ward) => (
            <button
              key={ward.id}
              type="button"
              className="dw-city-index__item"
              onClick={() => onOpenCity(ward.landmarks[0].tile)}
              aria-label={`查看${ward.name}`}
            >
              <i style={{ background: ward.color }} />
              <span>{ward.name}</span>
              <small>{ward.landmarks.length} 处</small>
            </button>
          ))}
        </div>
        <p className="dw-citypanel__tip">点击道路或路边地块，查看地标与所属街坊。</p>
      </aside>
    );
  }

  const city = ACTIVE_CITY;
  const landmark = city.landmarks.find((item) => item.id === tile.landmarkId);
  if (!landmark) return null;
  const ward = WARD_BY_ID[landmark.wardId];
  if (!ward) return null;
  const property = state.ownership[String(tile.index)];

  return (
    <aside className="dw-citypanel" data-testid="city-panel">
      <div className="dw-citypanel__compact">
        <CityScene cityId={city.id} />
        <div className="dw-citypanel__compact-copy">
          <div>
            <span className="dw-eyebrow">
              {ward.name} · {city.name}
            </span>
            <h2>{landmark.name}</h2>
          </div>
          <div className="dw-citypanel__compact-meta">
            <span>
              {property
                ? `${property.level} 级 · ${state.players[property.owner].name}`
                : `${formatMoney(landmark.price)} 两`}
            </span>
            <button
              type="button"
              className="dw-linkbtn"
              onClick={() => onOpenCity(tile.index)}
              data-action="city-detail"
            >
              长安详情
            </button>
          </div>
        </div>
      </div>
      <div className="dw-citypanel__full">
        <CityFullDetails state={state} tileIndex={tile.index} />
      </div>
      <p className="dw-citypanel__tip">点击道路或路边地块，查看地标与所属街坊。</p>
    </aside>
  );
}
