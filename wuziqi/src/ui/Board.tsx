import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactElement } from "react";
import { GOMOKU_LETTERS } from "../core/coords";
import {
  BLACK,
  WHITE,
  type Color,
  type GameState,
  type MoveRecord,
  type Stone,
} from "../core/types";

export const BOARD_CELL = 40;
export const BOARD_PAD = 42;
const STONE_RADIUS = BOARD_CELL * 0.46;
const STAR_RADIUS = BOARD_CELL * 0.085;
const HIT_TOLERANCE = BOARD_CELL * 0.78;
const STONE_FONT = '"Noto Serif CJK SC", "Songti SC", "STSong", Georgia, serif';

export function boardViewSize(size: number): number {
  return (size - 1) * BOARD_CELL + BOARD_PAD * 2;
}

/** 从棋盘 SVG 的 viewBox 坐标换算最近交叉点；超过容差返回 null。 */
export function vertexForPoint(x: number, y: number, size: number): number | null {
  const col = Math.round((x - BOARD_PAD) / BOARD_CELL);
  const row = Math.round((y - BOARD_PAD) / BOARD_CELL);
  if (col < 0 || col >= size || row < 0 || row >= size) return null;
  const centerX = BOARD_PAD + col * BOARD_CELL;
  const centerY = BOARD_PAD + row * BOARD_CELL;
  if (Math.hypot(x - centerX, y - centerY) > HIT_TOLERANCE) return null;
  return row * size + col + 0;
}

/** 15 路标准五子棋的五个星位（0 基）。 */
export function starPoints(size: number): Array<[number, number]> {
  if (size === 15) {
    return [
      [3, 3],
      [3, 11],
      [11, 3],
      [11, 11],
      [7, 7],
    ];
  }
  const low = Math.max(2, Math.floor(size / 4));
  const high = size - 1 - low;
  const center = Math.floor((size - 1) / 2);
  return [
    [low, low],
    [low, high],
    [high, low],
    [high, high],
    [center, center],
  ];
}

function centerOf(vertex: number, size: number): { x: number; y: number } {
  const col = vertex % size;
  const row = Math.floor(vertex / size);
  return { x: BOARD_PAD + col * BOARD_CELL, y: BOARD_PAD + row * BOARD_CELL };
}

interface BoardGridProps {
  size: number;
  view: number;
}

const BoardGrid = memo(function BoardGrid({ size, view }: BoardGridProps) {
  const points = useMemo(() => starPoints(size), [size]);
  const lines: number[] = [];
  for (let i = 0; i < size; i += 1) lines.push(BOARD_PAD + i * BOARD_CELL);
  const last = BOARD_PAD + (size - 1) * BOARD_CELL;
  const labelSize = BOARD_CELL * 0.42;
  const topLabelY = BOARD_PAD - BOARD_CELL * 0.4;
  const bottomLabelY = last + BOARD_CELL * 0.4;
  const leftLabelX = BOARD_PAD - BOARD_CELL * 0.4;
  const rightLabelX = last + BOARD_CELL * 0.4;

  return (
    <>
      <defs>
        <linearGradient id="wuziqi-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#55341e" />
          <stop offset="48%" stopColor="#321c0f" />
          <stop offset="100%" stopColor="#60391f" />
        </linearGradient>
        <linearGradient id="wuziqi-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#edc98f" />
          <stop offset="46%" stopColor="#dcae6b" />
          <stop offset="100%" stopColor="#c49150" />
        </linearGradient>
        <pattern id="wuziqi-grain" width="160" height="64" patternUnits="userSpaceOnUse">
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
        <radialGradient id="wuziqi-black-stone" cx="34%" cy="27%" r="78%">
          <stop offset="0%" stopColor="#727272" />
          <stop offset="42%" stopColor="#2a2a2a" />
          <stop offset="100%" stopColor="#050505" />
        </radialGradient>
        <radialGradient id="wuziqi-white-stone" cx="34%" cy="27%" r="80%">
          <stop offset="0%" stopColor="#fffdf5" />
          <stop offset="58%" stopColor="#efe7d6" />
          <stop offset="100%" stopColor="#c6b9a0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width={view} height={view} rx={34} fill="url(#wuziqi-frame)" />
      <rect
        x="13"
        y="13"
        width={view - 26}
        height={view - 26}
        rx={24}
        fill="url(#wuziqi-wood)"
      />
      <rect
        x="13"
        y="13"
        width={view - 26}
        height={view - 26}
        rx={24}
        fill="url(#wuziqi-grain)"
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

      <g
        fill="rgba(58, 34, 16, 0.88)"
        fontSize={labelSize}
        fontWeight="600"
        fontFamily={STONE_FONT}
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {Array.from({ length: size }, (_, col) => (
          <text key={`col-top-${col}`} x={BOARD_PAD + col * BOARD_CELL} y={topLabelY}>
            {GOMOKU_LETTERS[col]}
          </text>
        ))}
        {Array.from({ length: size }, (_, col) => (
          <text key={`col-bottom-${col}`} x={BOARD_PAD + col * BOARD_CELL} y={bottomLabelY}>
            {GOMOKU_LETTERS[col]}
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

interface WinningLineLayerProps {
  size: number;
  winningLine: readonly number[];
}

const WinningLineLayer = memo(function WinningLineLayer({
  size,
  winningLine,
}: WinningLineLayerProps) {
  if (winningLine.length < 2) return null;
  const first = centerOf(winningLine[0], size);
  const last = centerOf(winningLine[winningLine.length - 1], size);
  return (
    <g className="wuziqi-win-line" pointerEvents="none">
      <line
        x1={first.x}
        y1={first.y}
        x2={last.x}
        y2={last.y}
        stroke="rgba(60, 35, 15, 0.34)"
        strokeWidth={BOARD_CELL * 0.28}
        strokeLinecap="round"
      />
      <line
        x1={first.x}
        y1={first.y}
        x2={last.x}
        y2={last.y}
        stroke="rgba(250, 222, 160, 0.92)"
        strokeWidth={BOARD_CELL * 0.12}
        strokeLinecap="round"
      />
    </g>
  );
});

interface StonesLayerProps {
  size: number;
  board: readonly Stone[];
  moves: readonly MoveRecord[];
  lastMove: number | null;
  winningLine: readonly number[];
}

const StonesLayer = memo(function StonesLayer({
  size,
  board,
  moves,
  lastMove,
  winningLine,
}: StonesLayerProps) {
  const moveNumbers = useMemo(() => {
    const numbers = new Map<number, number>();
    moves.forEach((move, index) => numbers.set(move.vertex, index + 1));
    return numbers;
  }, [moves]);
  const winning = useMemo(() => new Set(winningLine), [winningLine]);
  const stones: ReactElement[] = [];

  for (let vertex = 0; vertex < board.length; vertex += 1) {
    const stone = board[vertex];
    if (stone !== BLACK && stone !== WHITE) continue;
    const color: Color = stone;
    const { x, y } = centerOf(vertex, size);
    const isLast = lastMove === vertex;
    const isWin = winning.has(vertex);
    const number = moveNumbers.get(vertex) ?? 0;
    stones.push(
      <g
        key={vertex}
        className={`wuziqi-stone${isLast ? " wuziqi-stone--last" : ""}${
          isWin ? " wuziqi-stone--win" : ""
        }`}
        data-vertex={vertex}
        data-color={color === BLACK ? "black" : "white"}
        data-move={number}
        transform={`translate(${x} ${y})`}
      >
        <circle cy={3.2} r={STONE_RADIUS} fill="rgba(20, 12, 6, 0.34)" />
        <circle
          r={STONE_RADIUS}
          fill={color === BLACK ? "url(#wuziqi-black-stone)" : "url(#wuziqi-white-stone)"}
          stroke={color === BLACK ? "rgba(0,0,0,0.55)" : "rgba(110,92,64,0.55)"}
          strokeWidth="0.8"
        />
        <ellipse
          cx={-STONE_RADIUS * 0.34}
          cy={-STONE_RADIUS * 0.38}
          rx={STONE_RADIUS * 0.32}
          ry={STONE_RADIUS * 0.2}
          fill={color === BLACK ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.78)"}
          transform="rotate(-28)"
        />
        {number > 0 ? (
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={STONE_FONT}
            fontSize={number < 100 ? STONE_RADIUS * 0.82 : STONE_RADIUS * 0.66}
            fontWeight="700"
            fill={
              color === BLACK
                ? "rgba(255, 246, 224, 0.94)"
                : "rgba(54, 32, 15, 0.9)"
            }
          >
            {number}
          </text>
        ) : null}
        {isLast ? (
          <circle
            r={STONE_RADIUS * 0.74}
            fill="none"
            stroke={
              color === BLACK ? "rgba(255, 246, 224, 0.78)" : "rgba(54, 32, 15, 0.68)"
            }
            strokeWidth="1.5"
          />
        ) : null}
        {isWin ? (
          <circle
            className="wuziqi-stone-ring"
            r={STONE_RADIUS * 0.95}
            fill="none"
            stroke="#f6d58c"
            strokeWidth="2.4"
          />
        ) : null}
      </g>,
    );
  }

  return <g pointerEvents="none">{stones}</g>;
});

export interface BoardProps {
  game: GameState;
  canPlay: boolean;
  onPlay: (vertex: number) => void;
}

export function Board({ game, canPlay, onPlay }: BoardProps) {
  const { size, board, lastMove, moves, winningLine, phase } = game;
  const view = boardViewSize(size);
  const [hover, setHover] = useState<number | null>(null);
  const playable = canPlay && phase === "playing";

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
    if (event.pointerType !== "mouse" || !playable) {
      if (hover !== null) setHover(null);
      return;
    }
    const vertex = pointFromEvent(event.clientX, event.clientY, event.currentTarget);
    if (vertex !== hover) setHover(vertex);
  };

  const handleClick = (event: ReactMouseEvent<SVGSVGElement>): void => {
    if (!playable) return;
    const vertex = pointFromEvent(event.clientX, event.clientY, event.currentTarget);
    if (vertex === null) return;
    onPlay(vertex);
  };

  const hoverX = hover === null ? 0 : BOARD_PAD + (hover % size) * BOARD_CELL;
  const hoverY = hover === null ? 0 : BOARD_PAD + Math.floor(hover / size) * BOARD_CELL;
  const showGhost = hover !== null && playable && board[hover] === 0;

  return (
    <svg
      className={`wuziqi-board${playable ? " is-interactive" : ""}`}
      viewBox={`0 0 ${view} ${view}`}
      role="group"
      aria-label={`五子棋棋盘，${size} 路，无禁手`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
      onClick={handleClick}
    >
      <BoardGrid size={size} view={view} />
      <WinningLineLayer size={size} winningLine={winningLine} />
      <StonesLayer
        size={size}
        board={board}
        moves={moves}
        lastMove={lastMove}
        winningLine={winningLine}
      />
      {showGhost ? (
        <g pointerEvents="none" className="wuziqi-ghost">
          <circle
            cx={hoverX}
            cy={hoverY}
            r={STONE_RADIUS}
            fill={game.turn === BLACK ? "rgba(0, 0, 0, 0.32)" : "rgba(255, 252, 240, 0.5)"}
            stroke="rgba(122, 92, 44, 0.75)"
            strokeWidth="2"
          />
        </g>
      ) : null}
    </svg>
  );
}
