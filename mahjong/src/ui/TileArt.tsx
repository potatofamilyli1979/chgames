import type { ReactNode } from "react";
import { tileRank, tileSuit } from "../core/tiles";
import type { TileId } from "../core/tiles";

/**
 * 传统麻将牌面：筒子用蓝/绿/红圆环，条子用竹节（1 条为小鸟），万子为汉字数字 + 萬，
 * 字牌为東南西北中發白，花牌为编号 1–4 / 一–四 与植物纹样。
 * 图案全部是原创内联 SVG，不依赖外部图片、字体或网络资源。
 */
const BLUE = "#244a92";
const GREEN = "#2c8a53";
const RED = "#c1372d";
const GOLD = "#d4a12a";
const WOOD = "#6b4a2b";
const TILE_WHITE = "#fffdf6";

const WAN_NUMERALS = ["一", "二", "三", "四", "伍", "六", "七", "八", "九"];
const HONOR_TEXT = ["東", "南", "西", "北", "", "發", "中"];
const FLOWER_TEXT = ["梅", "蘭", "竹", "菊", "春", "夏", "秋", "冬"];
const FLOWER_NUMBERS = ["1", "2", "3", "4", "一", "二", "三", "四"];

interface DotSpec {
  x: number;
  y: number;
  r: number;
  color: string;
}

/** 各点数的标准筒子排布与配色。 */
const DOT_LAYOUTS: Record<number, DotSpec[]> = {
  2: [
    { x: 30, y: 22, r: 11.5, color: BLUE },
    { x: 30, y: 58, r: 11.5, color: GREEN },
  ],
  3: [
    { x: 17, y: 17, r: 9.5, color: BLUE },
    { x: 30, y: 40, r: 9.5, color: RED },
    { x: 43, y: 63, r: 9.5, color: GREEN },
  ],
  4: [
    { x: 17, y: 21, r: 9, color: GREEN },
    { x: 43, y: 21, r: 9, color: BLUE },
    { x: 17, y: 59, r: 9, color: BLUE },
    { x: 43, y: 59, r: 9, color: GREEN },
  ],
  5: [
    { x: 16, y: 18, r: 8.4, color: GREEN },
    { x: 44, y: 18, r: 8.4, color: BLUE },
    { x: 30, y: 40, r: 9, color: RED },
    { x: 16, y: 62, r: 8.4, color: BLUE },
    { x: 44, y: 62, r: 8.4, color: GREEN },
  ],
  6: [
    { x: 18, y: 18, r: 7.6, color: GREEN },
    { x: 42, y: 18, r: 7.6, color: GREEN },
    { x: 18, y: 40, r: 7.6, color: RED },
    { x: 42, y: 40, r: 7.6, color: RED },
    { x: 18, y: 62, r: 7.6, color: RED },
    { x: 42, y: 62, r: 7.6, color: RED },
  ],
  7: [
    { x: 17, y: 14, r: 6, color: GREEN },
    { x: 30, y: 26, r: 6, color: GREEN },
    { x: 43, y: 38, r: 6, color: GREEN },
    { x: 17, y: 53, r: 6, color: RED },
    { x: 43, y: 53, r: 6, color: RED },
    { x: 17, y: 68, r: 6, color: RED },
    { x: 43, y: 68, r: 6, color: RED },
  ],
  8: [
    { x: 18, y: 16, r: 6.5, color: BLUE },
    { x: 42, y: 16, r: 6.5, color: BLUE },
    { x: 18, y: 32, r: 6.5, color: BLUE },
    { x: 42, y: 32, r: 6.5, color: BLUE },
    { x: 18, y: 48, r: 6.5, color: BLUE },
    { x: 42, y: 48, r: 6.5, color: BLUE },
    { x: 18, y: 64, r: 6.5, color: BLUE },
    { x: 42, y: 64, r: 6.5, color: BLUE },
  ],
  9: [
    { x: 14, y: 17, r: 6.2, color: BLUE },
    { x: 30, y: 17, r: 6.2, color: BLUE },
    { x: 46, y: 17, r: 6.2, color: BLUE },
    { x: 14, y: 40, r: 6.2, color: RED },
    { x: 30, y: 40, r: 6.2, color: RED },
    { x: 46, y: 40, r: 6.2, color: RED },
    { x: 14, y: 63, r: 6.2, color: GREEN },
    { x: 30, y: 63, r: 6.2, color: GREEN },
    { x: 46, y: 63, r: 6.2, color: GREEN },
  ],
};

function Dot({ x, y, r, color }: DotSpec) {
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={TILE_WHITE}
        stroke={color}
        strokeWidth={Math.max(2, r * 0.28)}
      />
      <circle
        cx={x}
        cy={y}
        r={r * 0.53}
        fill="none"
        stroke={color}
        strokeWidth={Math.max(1.15, r * 0.16)}
      />
      <circle cx={x} cy={y} r={r * 0.17} fill={color} />
    </g>
  );
}

/** 一筒：蓝色外圈、绿色花瓣环、红色圆心和白色十字。 */
function Rosette() {
  const petals = Array.from({ length: 12 }, (_, index) => {
    const radian = ((index * 30 - 90) * Math.PI) / 180;
    return {
      x: 30 + Math.cos(radian) * 16.4,
      y: 40 + Math.sin(radian) * 16.4,
      rotate: index * 30,
    };
  });
  return (
    <>
      <circle cx="30" cy="40" r="26" fill={TILE_WHITE} stroke={BLUE} strokeWidth="3.4" />
      {petals.map((petal) => (
        <ellipse
          key={petal.rotate}
          cx={petal.x}
          cy={petal.y}
          rx="4.2"
          ry="6.2"
          fill={TILE_WHITE}
          stroke={GREEN}
          strokeWidth="2"
          transform={`rotate(${petal.rotate} ${petal.x} ${petal.y})`}
        />
      ))}
      <circle cx="30" cy="40" r="11.4" fill={TILE_WHITE} stroke={GREEN} strokeWidth="2.2" />
      <circle cx="30" cy="40" r="8" fill={RED} />
      <path
        d="M30 33.4 V46.6 M23.4 40 H36.6"
        fill="none"
        stroke={TILE_WHITE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  );
}

function Dots({ rank }: { rank: number }) {
  if (rank === 1) return <Rosette />;
  return (
    <>
      {(DOT_LAYOUTS[rank] ?? []).map((dot, index) => (
        <Dot key={`${dot.x}-${dot.y}-${index}`} {...dot} />
      ))}
    </>
  );
}

function bambooPath(length: number, width: number): string {
  const h = length / 2;
  const w = width;
  return [
    `M ${-0.45 * w} 0`,
    `C ${-1.05 * w} ${-0.15 * h}, ${-1.05 * w} ${-0.55 * h}, ${-0.85 * w} ${-0.78 * h}`,
    `C ${-0.7 * w} ${-0.95 * h}, ${-0.35 * w} ${-h}, ${-0.15 * w} ${-h}`,
    `C ${0.15 * w} ${-h}, ${0.7 * w} ${-0.95 * h}, ${0.85 * w} ${-0.78 * h}`,
    `C ${1.05 * w} ${-0.55 * h}, ${1.05 * w} ${-0.15 * h}, ${0.45 * w} 0`,
    `C ${1.05 * w} ${0.15 * h}, ${1.05 * w} ${0.55 * h}, ${0.85 * w} ${0.78 * h}`,
    `C ${0.7 * w} ${0.95 * h}, ${0.35 * w} ${h}, ${0.15 * w} ${h}`,
    `C ${-0.15 * w} ${h}, ${-0.7 * w} ${0.95 * h}, ${-0.85 * w} ${0.78 * h}`,
    `C ${-1.05 * w} ${0.55 * h}, ${-1.05 * w} ${0.15 * h}, ${-0.45 * w} 0`,
    "Z",
  ].join(" ");
}

function BambooStick({
  x,
  y,
  length,
  color,
  angle = 0,
  width = 3.1,
}: {
  x: number;
  y: number;
  length: number;
  color: string;
  angle?: number;
  width?: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle})`}
      data-bamboo-length={length.toFixed(2)}
      data-bamboo-angle={angle.toFixed(2)}
      data-bamboo-y={y.toFixed(2)}
    >
      <path
        d={bambooPath(length, width)}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </g>
  );
}

function BambooBetween({
  x1,
  y1,
  x2,
  y2,
  color,
  width = 3,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width?: number;
}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return (
    <BambooStick
      x={(x1 + x2) / 2}
      y={(y1 + y2) / 2}
      length={Math.hypot(dx, dy)}
      color={color}
      angle={(Math.atan2(-dx, dy) * 180) / Math.PI}
      width={width}
    />
  );
}

/** 一条竹节构成的小鸟（幺鸡）。 */
function Bird() {
  return (
    <>
      <path
        d="M6 75 C15 65 21 73 30 65 C39 57 45 60 55 51"
        fill="none"
        stroke={GREEN}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M18 68 C14 61 16 54 21 48"
        fill="none"
        stroke={GREEN}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M39 59 C42 52 48 48 54 46"
        fill="none"
        stroke={GREEN}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Leaf x={22} y={54} angle={-35} length={7} width={2.4} />
      <Leaf x={48} y={47} angle={35} length={7} width={2.4} />
      <Leaf x={50} y={58} angle={70} length={6} width={2.2} />
      <path
        d="M36 48 C42 55 48 64 52 76 C45 69 40 63 34 56 Z"
        fill={RED}
        stroke={RED}
        strokeWidth="0.8"
      />
      <ellipse
        cx="30"
        cy="46"
        rx="10.5"
        ry="14.5"
        fill={TILE_WHITE}
        stroke={BLUE}
        strokeWidth="2.4"
        transform="rotate(-14 30 46)"
      />
      <path
        d="M26 44 C27 50 29 54 31 57 M30 42 C31 48 33 52 35 54 M33 41 C34 46 36 50 38 52"
        fill="none"
        stroke={BLUE}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M31 41 C38 38 45 41 49 48 C43 47 37 47 32 50 Z"
        fill={TILE_WHITE}
        stroke={GREEN}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M36 44 C40 44 43 46 46 49"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="27" cy="28" r="8.8" fill={TILE_WHITE} stroke={BLUE} strokeWidth="2.4" />
      <path
        d="M22 20 C23 12 31 9 39 11 C34 15 32 20 34 25 C29 22 25 20 22 20 Z"
        fill={RED}
      />
      <path
        d="M19 27 L10 31 L20 34 Z"
        fill={GOLD}
        stroke={BLUE}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="28" cy="27" r="2.3" fill={TILE_WHITE} stroke={BLUE} strokeWidth="1.1" />
      <circle cx="28" cy="27" r="0.85" fill={BLUE} />
      <path
        d="M29 60 L27 69 M34 59 L36 67"
        fill="none"
        stroke={BLUE}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </>
  );
}

/**
 * 八条的上下两个竹节：默认是 W（斜竹中心偏下），`inverted` 是上下颠倒的 M
 * （斜竹中心偏上）。八条应为上 W、下 M。
 */
function MGlyph({ top, inverted = false }: { top: number; inverted?: boolean }) {
  const bottom = top + 24;
  const diagonalBase = inverted ? top : bottom;
  const peak = inverted ? bottom - 3 : top + 3;
  return (
    <>
      <BambooBetween x1={17} y1={top} x2={17} y2={bottom} color={GREEN} width={2.8} />
      <BambooBetween x1={43} y1={top} x2={43} y2={bottom} color={GREEN} width={2.8} />
      <BambooBetween x1={17} y1={diagonalBase} x2={30} y2={peak} color={GREEN} width={2.8} />
      <BambooBetween x1={30} y1={peak} x2={43} y2={diagonalBase} color={GREEN} width={2.8} />
    </>
  );
}

function Sticks({ rank }: { rank: number }) {
  if (rank === 1) return <Bird />;
  if (rank === 2) {
    return (
      <>
        <BambooStick x={30} y={22} length={24} color={GREEN} />
        <BambooStick x={30} y={58} length={24} color={GREEN} />
      </>
    );
  }
  if (rank === 3) {
    return (
      <>
        <BambooStick x={30} y={22} length={24} color={GREEN} />
        <BambooStick x={19} y={58} length={24} color={GREEN} />
        <BambooStick x={41} y={58} length={24} color={GREEN} />
      </>
    );
  }
  if (rank === 4) {
    return (
      <>
        <BambooStick x={19} y={22} length={24} color={GREEN} />
        <BambooStick x={41} y={22} length={24} color={GREEN} />
        <BambooStick x={19} y={58} length={24} color={GREEN} />
        <BambooStick x={41} y={58} length={24} color={GREEN} />
      </>
    );
  }
  if (rank === 5) {
    return (
      <>
        <BambooStick x={18} y={22} length={24} color={GREEN} />
        <BambooStick x={42} y={22} length={24} color={GREEN} />
        <BambooStick x={30} y={40} length={24} color={RED} />
        <BambooStick x={18} y={58} length={24} color={GREEN} />
        <BambooStick x={42} y={58} length={24} color={GREEN} />
      </>
    );
  }
  if (rank === 6) {
    return (
      <>
        {[15, 30, 45].map((x) => (
          <BambooStick key={`top-${x}`} x={x} y={22} length={24} color={GREEN} />
        ))}
        {[15, 30, 45].map((x) => (
          <BambooStick key={`bottom-${x}`} x={x} y={58} length={24} color={GREEN} />
        ))}
      </>
    );
  }
  if (rank === 7) {
    return (
      <>
        <BambooStick x={30} y={16} length={18} color={RED} width={2.8} />
        {[16, 30, 44].map((x) => (
          <BambooStick
            key={`mid-${x}`}
            x={x}
            y={40}
            length={18}
            color={x === 30 ? BLUE : GREEN}
            width={2.9}
          />
        ))}
        {[16, 30, 44].map((x) => (
          <BambooStick
            key={`low-${x}`}
            x={x}
            y={64}
            length={18}
            color={x === 30 ? BLUE : GREEN}
            width={2.9}
          />
        ))}
      </>
    );
  }
  if (rank === 8) {
    return (
      <>
        <MGlyph top={10} />
        <MGlyph top={46} inverted />
      </>
    );
  }
  return (
    <>
      {[16, 40, 64].map((y) =>
        [16, 30, 44].map((x) => (
          <BambooStick
            key={`${x}-${y}`}
            x={x}
            y={y}
            length={18}
            color={x === 30 ? RED : GREEN}
            width={2.9}
          />
        )),
      )}
    </>
  );
}

function Leaf({
  x,
  y,
  angle,
  length = 9,
  width = 3,
  color = GREEN,
}: {
  x: number;
  y: number;
  angle: number;
  length?: number;
  width?: number;
  color?: string;
}) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={width}
      ry={length}
      fill={color}
      opacity="0.9"
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
}

function Blossom({
  cx,
  cy,
  size,
  color,
  petals = 5,
}: {
  cx: number;
  cy: number;
  size: number;
  color: string;
  petals?: number;
}) {
  return (
    <g>
      {Array.from({ length: petals }, (_, index) => {
        const angle = -90 + (index * 360) / petals;
        const radian = (angle * Math.PI) / 180;
        return (
          <circle
            key={index}
            cx={cx + Math.cos(radian) * size * 0.55}
            cy={cy + Math.sin(radian) * size * 0.55}
            r={size * 0.42}
            fill={TILE_WHITE}
            stroke={color}
            strokeWidth="1.3"
          />
        );
      })}
      <circle cx={cx} cy={cy} r={size * 0.26} fill={GOLD} stroke={color} strokeWidth="0.8" />
    </g>
  );
}

function Chrysanthemum({
  cx,
  cy,
  size,
  color,
}: {
  cx: number;
  cy: number;
  size: number;
  color: string;
}) {
  return (
    <g>
      {Array.from({ length: 12 }, (_, index) => {
        const angle = index * 30;
        const radian = (angle * Math.PI) / 180;
        const x = cx + Math.cos(radian) * size * 0.55;
        const y = cy + Math.sin(radian) * size * 0.55;
        return (
          <ellipse
            key={index}
            cx={x}
            cy={y}
            rx={size * 0.17}
            ry={size * 0.48}
            fill={TILE_WHITE}
            stroke={color}
            strokeWidth="1.1"
            transform={`rotate(${angle + 90} ${x} ${y})`}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={size * 0.22} fill={GOLD} stroke={color} strokeWidth="0.8" />
    </g>
  );
}

function Lotus({
  cx,
  cy,
  size,
  color,
}: {
  cx: number;
  cy: number;
  size: number;
  color: string;
}) {
  return (
    <g>
      {[-75, -50, -25, 0, 25, 50, 75].map((angle) => {
        const radian = (angle * Math.PI) / 180;
        const x = cx + Math.sin(radian) * size * 0.55;
        const y = cy - Math.cos(radian) * size * 0.55;
        return (
          <ellipse
            key={angle}
            cx={x}
            cy={y}
            rx={size * 0.22}
            ry={size * 0.58}
            fill={TILE_WHITE}
            stroke={color}
            strokeWidth="1.3"
            transform={`rotate(${angle} ${x} ${y})`}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={size * 0.22} fill={GOLD} stroke={color} strokeWidth="0.8" />
    </g>
  );
}

function PlumPlant({ color = RED, mirror = false }: { color?: string; mirror?: boolean }) {
  return (
    <g transform={mirror ? "translate(60 0) scale(-1 1)" : undefined}>
      <path
        d="M8 74 C16 67 20 68 26 60 C32 52 39 53 52 42"
        fill="none"
        stroke={WOOD}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M19 67 C16 60 17 54 21 49"
        fill="none"
        stroke={WOOD}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M36 54 C39 47 43 43 49 40"
        fill="none"
        stroke={WOOD}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <Leaf x={14} y={59} angle={-55} length={7} width={2.5} />
      <Leaf x={25} y={61} angle={32} length={7} width={2.5} />
      <Leaf x={40} y={48} angle={-48} length={7} width={2.5} />
      <Leaf x={47} y={54} angle={65} length={7} width={2.5} />
      <Blossom cx={18} cy={52} size={7} color={color} />
      <Blossom cx={33} cy={44} size={8} color={color} />
      <Blossom cx={48} cy={36} size={7} color={color} />
    </g>
  );
}

function OrchidPlant() {
  return (
    <g>
      <path
        d="M30 74 C27 61 20 46 12 34"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M30 74 C31 58 26 40 21 25"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M31 74 C35 60 42 49 48 41"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M29 74 C25 62 18 54 11 49"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M32 74 C36 63 43 57 51 54"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <Blossom cx={21} cy={37} size={5} color={RED} />
      <Blossom cx={40} cy={47} size={5} color={RED} />
      <Leaf x={16} y={60} angle={-40} length={8} width={2.4} />
      <Leaf x={45} y={58} angle={55} length={8} width={2.4} />
    </g>
  );
}

function BambooPlant() {
  return (
    <g>
      <path
        d="M20 74 L20 30"
        fill="none"
        stroke={GREEN}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M31 74 L30 26"
        fill="none"
        stroke={GREEN}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M42 74 L40 34"
        fill="none"
        stroke={GREEN}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M17.5 56 H22.5 M28.5 50 H33 M37.5 58 H42.5 M17.5 40 H22.5 M28.5 36 H33 M37.5 44 H42.5"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.2"
      />
      <Leaf x={14} y={40} angle={-45} length={9} width={2.5} />
      <Leaf x={25} y={36} angle={-35} length={9} width={2.5} />
      <Leaf x={38} y={42} angle={40} length={9} width={2.5} />
      <Leaf x={47} y={48} angle={50} length={9} width={2.5} />
      <Blossom cx={26} cy={64} size={6} color={RED} />
    </g>
  );
}

function ChrysanthemumPlant({ color = RED }: { color?: string }) {
  return (
    <g>
      <path
        d="M30 74 C28 64 32 56 31 46"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <Leaf x={21} y={58} angle={-50} length={10} width={3.4} />
      <Leaf x={41} y={60} angle={50} length={10} width={3.4} />
      <Leaf x={20} y={70} angle={-65} length={8} width={2.8} />
      <Leaf x={42} y={72} angle={65} length={8} width={2.8} />
      <Chrysanthemum cx={30} cy={35} size={12} color={color} />
    </g>
  );
}

function PeonyPlant() {
  const color = "#c3486f";
  return (
    <g>
      <path
        d="M30 75 C29 66 31 58 30 50"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <Leaf x={20} y={59} angle={-55} length={10} width={3.5} />
      <Leaf x={40} y={59} angle={55} length={10} width={3.5} />
      <Leaf x={21} y={69} angle={-70} length={8} width={3} />
      <Leaf x={39} y={69} angle={70} length={8} width={3} />
      <Blossom cx={30} cy={39} size={13} color={color} petals={6} />
      <Blossom cx={17} cy={48} size={6} color={color} />
      <Blossom cx={43} cy={47} size={6} color={color} />
    </g>
  );
}

function LotusPlant() {
  return (
    <g>
      <path
        d="M30 75 C28 66 31 58 30 50"
        fill="none"
        stroke={GREEN}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <ellipse cx="30" cy="67" rx="15" ry="6" fill={GREEN} opacity="0.86" />
      <path
        d="M30 62 C29 66 29 69 30 73"
        fill="none"
        stroke={TILE_WHITE}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <Lotus cx={30} cy={43} size={15} color="#c94d6c" />
      <Leaf x={15} y={61} angle={-35} length={9} width={3.2} />
      <Leaf x={45} y={61} angle={35} length={9} width={3.2} />
    </g>
  );
}

function Flower({ rank }: { rank: number }) {
  const number = FLOWER_NUMBERS[rank - 1] ?? "";
  let plant: ReactNode = null;
  if (rank === 1) plant = <PlumPlant />;
  else if (rank === 2) plant = <OrchidPlant />;
  else if (rank === 3) plant = <BambooPlant />;
  else if (rank === 4) plant = <ChrysanthemumPlant />;
  else if (rank === 5) plant = <PeonyPlant />;
  else if (rank === 6) plant = <LotusPlant />;
  else if (rank === 7) plant = <ChrysanthemumPlant color="#c9972f" />;
  else if (rank === 8) plant = <PlumPlant mirror />;
  return (
    <>
      {plant}
      <text
        x="13"
        y="21"
        textAnchor="middle"
        fontSize={rank <= 4 ? "15" : "14"}
        fill={rank <= 4 ? RED : BLUE}
        className="mj-tile-art__text mj-tile-art__number"
      >
        {number}
      </text>
    </>
  );
}

/**
 * 标准麻将牌面。牌面全部由内联 SVG 组成，可随主题或无网络环境使用。
 */
export function TileArt({ tile }: { tile: TileId }) {
  const suit = tileSuit(tile);
  const rank = tileRank(tile);
  let content: ReactNode = null;

  if (suit === "m") {
    content = (
      <>
        <text
          x="30"
          y="31"
          textAnchor="middle"
          fontSize="31"
          fill={BLUE}
          className="mj-tile-art__text"
        >
          {WAN_NUMERALS[rank - 1] ?? ""}
        </text>
        <text
          x="30"
          y="70"
          textAnchor="middle"
          fontSize="34"
          fill={RED}
          className="mj-tile-art__text"
        >
          萬
        </text>
      </>
    );
  } else if (suit === "p") {
    content = <Dots rank={rank} />;
  } else if (suit === "s") {
    content = <Sticks rank={rank} />;
  } else if (suit === "z") {
    if (rank === 5) {
      content = (
        <>
          <rect
            x="13"
            y="16"
            width="34"
            height="48"
            rx="4"
            fill="none"
            stroke={BLUE}
            strokeWidth="3.2"
          />
          <rect
            x="19"
            y="22"
            width="22"
            height="36"
            rx="2"
            fill="none"
            stroke={BLUE}
            strokeWidth="2.2"
          />
        </>
      );
    } else {
      content = (
        <text
          x="30"
          y={rank === 7 ? "58" : "57"}
          textAnchor="middle"
          fontSize={rank === 7 ? "46" : "44"}
          fill={rank === 7 ? RED : rank === 6 ? GREEN : BLUE}
          className="mj-tile-art__text"
        >
          {HONOR_TEXT[rank - 1] ?? ""}
        </text>
      );
    }
  } else if (suit === "f") {
    content = <Flower rank={rank} />;
  }

  return (
    <svg
      className="mj-tile-art"
      viewBox="0 0 60 80"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      data-flower={suit === "f" ? FLOWER_TEXT[rank - 1] : undefined}
    >
      {content}
    </svg>
  );
}
