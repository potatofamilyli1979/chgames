import type { PlayEffect } from "../effects";
import { ConsecutivePairsEffect } from "./ConsecutivePairsEffect";
import { DouDizhuBombEffect } from "./DouDizhuBombEffect";
import { FourWithEffect } from "./FourWithEffect";
import { PlaneEffect } from "./PlaneEffect";
import { RocketEffect } from "./RocketEffect";
import { StraightEffect } from "./StraightEffect";
import { TripleWithEffect } from "./TripleWithEffect";

/** 新即梦特效共用的画面缩放；牌桌外的绝对定位画布以屏幕中心为锚点。 */
const EFFECT_SCALE = 0.85;

export function SpecialEffect({ effect }: { effect: PlayEffect }) {
  if (effect.kind === "bomb") {
    return (
      <DouDizhuBombEffect
        active
        playKey={effect.id}
        label={`${effect.label}!`}
        scale={EFFECT_SCALE}
        zIndex={25}
      />
    );
  }

  const common = {
    active: true,
    playKey: effect.id,
    scale: EFFECT_SCALE,
    zIndex: 25,
  } as const;

  switch (effect.kind) {
    case "straight":
      return <StraightEffect {...common} label="顺子" />;
    case "chain":
      return <ConsecutivePairsEffect {...common} label="连对" />;
    case "plane":
      return <PlaneEffect {...common} label="飞机" />;
    case "triple":
      return <TripleWithEffect {...common} label="三带" />;
    case "four":
      return <FourWithEffect {...common} label="四带" />;
    case "rocket":
      return <RocketEffect {...common} label="王炸!" />;
    default:
      return null;
  }
}
