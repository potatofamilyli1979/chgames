import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactElement } from "react";
import { simulateMove } from "../core/board";
import { GTP_LETTERS } from "../core/coords";
import {
  BLACK,
  WHITE,
  type BoardSize,
  type Color,
  type GameState,
  type Stone,
} from "../core/types";

export const BOARD_CELL = 40;
export const BOARD_PAD = 42;
const STONE_RADIUS = BOARD_CELL * 0.46;
const STAR_RADIUS = BOARD_CELL * 0.085;
const HIT_TOLERANCE = BOARD_CELL * 0.78;

export interface CaptureEffect {
  id: number;
  color: Color;
  vertices: readonly number[];
}

export function boardViewSize(size: number): number {
  return (size - 1) * BOARD_CELL + BOARD_PAD * 2;
}

/** 从棋盘 SVG 的 viewBox 坐标换算最近交叉点；超过容差（主要落在坐标/边框外）返回 null。 */
export function vertexForPoint(x: number, y: number, size: number): number | null {
  const col = Math.round((x - BOARD_PAD) / BOARD_CELL);
  const row = Math.round((y - BOARD_PAD) / BOARD_CELL);
  if (col < 0 || col >= size || row < 0 || row >= size) return null;
  const centerX = BOARD_PAD + col * BOARD_CELL;
  const centerY = BOARD_PAD + row * BOARD_CELL;
  if (Math.hypot(x - centerX, y - centerY) > HIT_TOLERANCE) return null;
  // 归一化 -0，避免边缘命中时返回 -0。
  return row * size + col + 0;
}

function starPoints(size: BoardSize): Array<[number, number]> {
  const lines = size === 19 ? [3, 9, 15] : size === 13 ? [3, 6, 9] : [2, 4, 6];
  const points: Array<[number, number]> = [];
  for (const row of lines) {
    for (const col of lines) points.push([row, col]);
  }
  return points;
}

interface BoardGridProps {
  size: BoardSize;
  view: number;
}

const BoardGrid = memo(function BoardGrid({ size, view }: BoardGridProps) {
  const points = useMemo(() => starPoints(size), [size]);
  const lines: number[] = [];
  for (let i = 0; i < size; i += 1) lines.push(BOARD_PAD + i * BOARD_CELL);
  const last = BOARD_PAD + (size - 1) * BOARD_CELL;
  // 坐标放在木面内、靠近格线，避免压在深色边框上导致半截难辨。
  const labelSize = BOARD_CELL * 0.42;
  const topLabelY = BOARD_PAD - BOARD_CELL * 0.4;
  const bottomLabelY = last + BOARD_CELL * 0.4;
  const leftLabelX = BOARD_PAD - BOARD_CELL * 0.4;
  const rightLabelX = last + BOARD_CELL * 0.4;

  return (
    <>
      <defs>
        <linearGradient id="weiqi-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4d2f1c" />
          <stop offset="48%" stopColor="#2f1b10" />
          <stop offset="100%" stopColor="#57351f" />
        </linearGradient>
        <linearGradient id="weiqi-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8c489" />
          <stop offset="46%" stopColor="#d9ab67" />
          <stop offset="100%" stopColor="#c18e4d" />
        </linearGradient>
        <pattern id="weiqi-grain" width="160" height="64" patternUnits="userSpaceOnUse">
          <path
            d="M0 12 C40 7 80 17 160 10"
            fill="none"
            stroke="rgba(104, 65, 28, 0.16)"
            strokeWidth="2"
          />
          <path
            d="M0 34 C50 28 110 40 160 31"
            fill="none"
            stroke="rgba(104, 65, 28, 0.11)"
            strokeWidth="1.6"
          />
          <path
            d="M0 54 C35 50 90 58 160 50"
            fill="none"
            stroke="rgba(255, 236, 196, 0.13)"
            strokeWidth="1.4"
          />
        </pattern>
        <radialGradient id="weiqi-black-stone" cx="34%" cy="27%" r="78%">
          <stop offset="0%" stopColor="#6e6e6e" />
          <stop offset="42%" stopColor="#2a2a2a" />
          <stop offset="100%" stopColor="#050505" />
        </radialGradient>
        <radialGradient id="weiqi-white-stone" cx="34%" cy="27%" r="80%">
          <stop offset="0%" stopColor="#fffdf5" />
          <stop offset="58%" stopColor="#efe7d6" />
          <stop offset="100%" stopColor="#c6b9a0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width={view} height={view} rx={34} fill="url(#weiqi-frame)" />
      <rect
        x="13"
        y="13"
        width={view - 26}
        height={view - 26}
        rx={24}
        fill="url(#weiqi-wood)"
      />
      <rect
        x="13"
        y="13"
        width={view - 26}
        height={view - 26}
        rx={24}
        fill="url(#weiqi-grain)"
        opacity="0.75"
      />
      <rect
        x="13"
        y="13"
        width={view - 26}
        height={view - 26}
        rx={24}
        fill="none"
        stroke="rgba(48, 25, 10, 0.35)"
        strokeWidth="2"
      />

      {/* 网格线 */}
      <g stroke="#4f321b" strokeLinecap="square" opacity="0.86">
        {lines.map((position, index) => (
          <line
            key={`h-${index}`}
            x1={BOARD_PAD}
            x2={last}
            y1={position}
            y2={position}
            strokeWidth={index === 0 || index === size - 1 ? 2.1 : 1.15}
          />
        ))}
        {lines.map((position, index) => (
          <line
            key={`v-${index}`}
            x1={position}
            x2={position}
            y1={BOARD_PAD}
            y2={last}
            strokeWidth={index === 0 || index === size - 1 ? 2.1 : 1.15}
          />
        ))}
      </g>

      {/* 星位 */}
      <g fill="#3a2412">
        {points.map(([row, col]) => (
          <circle
            key={`star-${row}-${col}`}
            cx={BOARD_PAD + col * BOARD_CELL}
            cy={BOARD_PAD + row * BOARD_CELL}
            r={STAR_RADIUS}
          />
        ))}
      </g>

      {/* 坐标：A–T 跳过 I，行号由下往上 */}
      <g
        fill="rgba(58, 34, 16, 0.88)"
        fontSize={labelSize}
        fontWeight="600"
        fontFamily='"Noto Serif CJK SC", "Songti SC", "STSong", Georgia, serif'
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {Array.from({ length: size }, (_, col) => (
          <text key={`col-top-${col}`} x={BOARD_PAD + col * BOARD_CELL} y={topLabelY}>
            {GTP_LETTERS[col]}
          </text>
        ))}
        {Array.from({ length: size }, (_, col) => (
          <text key={`col-bottom-${col}`} x={BOARD_PAD + col * BOARD_CELL} y={bottomLabelY}>
            {GTP_LETTERS[col]}
          </text>
        ))}
        {Array.from({ length: size }, (_, row) => (
          <text key={`row-left-${row}`} x={leftLabelX} y={BOARD_PAD + row * BOARD_CELL}>
            {size - row}
          </text>
        ))}
        {Array.from({ length: size }, (_, row) => (
          <text key={`row-right-${row}`} x={rightLabelX} y={BOARD_PAD + row * BOARD_CELL}>
            {size - row}
          </text>
        ))}
      </g>
    </>
  );
});

interface StonesLayerProps {
  size: BoardSize;
  board: readonly Stone[];
  lastMove: number | null;
  deadStones: readonly number[];
  captureFx: CaptureEffect | null;
}

const StonesLayer = memo(function StonesLayer({
  size,
  board,
  lastMove,
  deadStones,
  captureFx,
}: StonesLayerProps) {
  const dead = useMemo(() => new Set(deadStones), [deadStones]);
  const stones: ReactElement[] = [];
  for (let vertex = 0; vertex < board.length; vertex += 1) {
    const stone = board[vertex];
    if (stone !== BLACK && stone !== WHITE) continue;
    const col = vertex % size;
    const row = Math.floor(vertex / size);
    const x = BOARD_PAD + col * BOARD_CELL;
    const y = BOARD_PAD + row * BOARD_CELL;
    const isDead = dead.has(vertex);
    stones.push(
      <g
        key={vertex}
        className={`weiqi-stone${isDead ? " weiqi-stone--dead" : ""}${
          lastMove === vertex && !isDead ? " weiqi-stone--last" : ""
        }`}
        transform={`translate(${x} ${y})`}
      >
        <circle cy={3.2} r={STONE_RADIUS} fill="rgba(20, 12, 6, 0.34)" />
        <circle
          r={STONE_RADIUS}
          fill={stone === BLACK ? "url(#weiqi-black-stone)" : "url(#weiqi-white-stone)"}
          stroke={stone === BLACK ? "rgba(0,0,0,0.55)" : "rgba(110,92,64,0.55)"}
          strokeWidth="0.8"
        />
        <ellipse
          cx={-STONE_RADIUS * 0.34}
          cy={-STONE_RADIUS * 0.38}
          rx={STONE_RADIUS * 0.32}
          ry={STONE_RADIUS * 0.2}
          fill={stone === BLACK ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.78)"}
          transform="rotate(-28)"
        />
        {lastMove === vertex && !isDead ? (
          <g>
            <circle
              r={STONE_RADIUS * 0.72}
              fill="none"
              stroke={stone === BLACK ? "rgba(255, 246, 224, 0.86)" : "rgba(54, 32, 15, 0.78)"}
              strokeWidth="1.6"
            />
            <circle
              r={STONE_RADIUS * 0.19}
              fill={stone === BLACK ? "rgba(255, 246, 224, 0.95)" : "rgba(54, 32, 15, 0.9)"}
            />
          </g>
        ) : null}
        {isDead ? (
          <g stroke="rgba(120, 30, 22, 0.9)" strokeWidth="2.4" strokeLinecap="round">
            <line x1={-STONE_RADIUS * 0.5} y1={-STONE_RADIUS * 0.5} x2={STONE_RADIUS * 0.5} y2={STONE_RADIUS * 0.5} />
            <line x1={STONE_RADIUS * 0.5} y1={-STONE_RADIUS * 0.5} x2={-STONE_RADIUS * 0.5} y2={STONE_RADIUS * 0.5} />
          </g>
        ) : null}
      </g>,
    );
  }

  const effects: ReactElement[] = [];
  if (captureFx) {
    for (const vertex of captureFx.vertices) {
      const col = vertex % size;
      const row = Math.floor(vertex / size);
      effects.push(
        <g
          key={`capture-${captureFx.id}-${vertex}`}
          className="weiqi-captured-stone"
          transform={`translate(${BOARD_PAD + col * BOARD_CELL} ${BOARD_PAD + row * BOARD_CELL})`}
        >
          <circle
            r={STONE_RADIUS}
            fill={captureFx.color === BLACK ? "url(#weiqi-black-stone)" : "url(#weiqi-white-stone)"}
          />
        </g>,
      );
    }
  }

  return (
    <g pointerEvents="none">
      {stones}
      {effects}
    </g>
  );
});

interface TerritoryLayerProps {
  size: BoardSize;
  territory: readonly number[] | null;
  board: readonly Stone[];
}

const TerritoryLayer = memo(function TerritoryLayer({
  size,
  territory,
  board,
}: TerritoryLayerProps) {
  if (!territory) return null;
  const marks: ReactElement[] = [];
  for (let vertex = 0; vertex < territory.length; vertex += 1) {
    const owner = territory[vertex];
    if (owner !== BLACK && owner !== WHITE) continue;
    // 有活子的点不画地域；死子点下面仍画出归属，方便看清。
    if (board[vertex] !== 0 && territory[vertex] === 0) continue;
    const col = vertex % size;
    const row = Math.floor(vertex / size);
    const x = BOARD_PAD + col * BOARD_CELL;
    const y = BOARD_PAD + row * BOARD_CELL;
    marks.push(
      <rect
        key={`territory-${vertex}`}
        className="weiqi-territory"
        data-owner={owner === BLACK ? "black" : "white"}
        x={x - BOARD_CELL * 0.18}
        y={y - BOARD_CELL * 0.18}
        width={BOARD_CELL * 0.36}
        height={BOARD_CELL * 0.36}
        rx={BOARD_CELL * 0.07}
        fill={owner === BLACK ? "rgba(22, 17, 12, 0.5)" : "rgba(255, 250, 236, 0.7)"}
        stroke={owner === BLACK ? "rgba(22,17,12,0.15)" : "rgba(90,65,36,0.35)"}
        strokeWidth="0.8"
      />,
    );
  }
  return <g pointerEvents="none">{marks}</g>;
});

export interface BoardProps {
  game: GameState;
  canPlay: boolean;
  territory: readonly number[] | null;
  captureFx: CaptureEffect | null;
  onPlay: (vertex: number) => void;
  onToggleDead: (vertex: number) => void;
}

export function Board({
  game,
  canPlay,
  territory,
  captureFx,
  onPlay,
  onToggleDead,
}: BoardProps) {
  const { size, board, lastMove } = game;
  const view = boardViewSize(size);
  const [hover, setHover] = useState<number | null>(null);
  const [hoverLegal, setHoverLegal] = useState(false);

  useEffect(() => {
    setHover(null);
  }, [game]);

  const pointFromEvent = useCallback(
    (clientX: number, clientY: number, element: SVGSVGElement): number | null => {
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return null;
      const x = ((clientX - box.left) / box.width) * view;
      const y = ((clientY - box.top) / box.height) * view;
      return vertexForPoint(x, y, size);
    },
    [size, view],
  );

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
    if (event.pointerType !== "mouse" || !canPlay) {
      if (hover !== null) setHover(null);
      return;
    }
    const vertex = pointFromEvent(event.clientX, event.clientY, event.currentTarget);
    if (vertex === hover) return;
    setHover(vertex);
    setHoverLegal(vertex !== null && board[vertex] === 0 && simulateMove(game, vertex).legal);
  };

  const handleClick = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const vertex = pointFromEvent(event.clientX, event.clientY, event.currentTarget);
    if (vertex === null) return;
    if (game.phase === "scoring") {
      if (board[vertex] !== 0) onToggleDead(vertex);
      return;
    }
    if (!canPlay) return;
    onPlay(vertex);
  };

  const hoverX = hover === null ? 0 : BOARD_PAD + (hover % size) * BOARD_CELL;
  const hoverY = hover === null ? 0 : BOARD_PAD + Math.floor(hover / size) * BOARD_CELL;
  const showGhost =
    hover !== null && canPlay && game.phase === "playing" && board[hover] === 0;

  return (
    <svg
      className={`weiqi-board${canPlay || game.phase === "scoring" ? " is-interactive" : ""}`}
      viewBox={`0 0 ${view} ${view}`}
      role="group"
      aria-label={`围棋棋盘，${size} 路`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
      onClick={handleClick}
    >
      <BoardGrid size={size} view={view} />
      <TerritoryLayer size={size} territory={territory} board={board} />
      <StonesLayer
        size={size}
        board={board}
        lastMove={lastMove}
        deadStones={game.deadStones}
        captureFx={captureFx}
      />
      {showGhost ? (
        <g pointerEvents="none" className="weiqi-ghost">
          <circle
            cx={hoverX}
            cy={hoverY}
            r={STONE_RADIUS}
            fill={game.turn === BLACK ? "rgba(0, 0, 0, 0.34)" : "rgba(255, 252, 240, 0.55)"}
            stroke={hoverLegal ? "rgba(74, 128, 90, 0.9)" : "rgba(160, 52, 38, 0.8)"}
            strokeWidth="2"
            strokeDasharray={hoverLegal ? undefined : "5 4"}
          />
        </g>
      ) : null}
    </svg>
  );
}
