import { memo, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  type Board as BoardState,
  type Move,
  type Side,
  colOf,
  encodeMove,
  moveFrom,
  moveTo,
  pieceChar,
  rowOf,
  sideOfPiece,
} from "../core/types";

const CELL = 100;
const MARGIN = 50;
const VIEW_WIDTH = 900;
const VIEW_HEIGHT = 1000;

const MARKER_POINTS: Array<[number, number]> = [];
for (const row of [3, 6]) {
  for (const col of [0, 2, 4, 6, 8]) MARKER_POINTS.push([row, col]);
}
for (const row of [2, 7]) {
  for (const col of [1, 7]) MARKER_POINTS.push([row, col]);
}

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const COLS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

function pointX(sq: number): number {
  return MARGIN + colOf(sq) * CELL;
}

function pointY(sq: number): number {
  return MARGIN + rowOf(sq) * CELL;
}

const BoardGrid = memo(function BoardGrid() {
  return (
    <>
      <defs>
        <linearGradient id="xq-board-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f1d9ab" />
          <stop offset="52%" stopColor="#e4c086" />
          <stop offset="100%" stopColor="#d2a564" />
        </linearGradient>
        <radialGradient id="xq-piece-ivory" cx="35%" cy="28%" r="82%">
          <stop offset="0%" stopColor="#fff8e6" />
          <stop offset="68%" stopColor="#f2dfbb" />
          <stop offset="100%" stopColor="#d9be8f" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width={VIEW_WIDTH} height={VIEW_HEIGHT} rx="26" fill="url(#xq-board-bg)" />
      <rect
        x="30"
        y="30"
        width="840"
        height="940"
        rx="16"
        fill="none"
        stroke="#6a4726"
        strokeWidth="5"
        opacity="0.82"
      />

      {/* 棋盘横线 */}
      <g stroke="#6a4726" strokeLinecap="round">
        {ROWS.map((row) => (
          <line
            key={`h-${row}`}
            x1={MARGIN}
            x2={VIEW_WIDTH - MARGIN}
            y1={MARGIN + row * CELL}
            y2={MARGIN + row * CELL}
            strokeWidth={row === 0 || row === 9 ? 3.4 : 2.4}
          />
        ))}
      </g>
      {/* 棋盘竖线：中间八条在楚河汉界处断开 */}
      <g stroke="#6a4726" strokeLinecap="round">
        {COLS.map((col) => {
          const x = MARGIN + col * CELL;
          if (col === 0 || col === 8) {
            return <line key={`v-${col}`} x1={x} x2={x} y1={MARGIN} y2={VIEW_HEIGHT - MARGIN} strokeWidth="3" />;
          }
          return (
            <g key={`v-${col}`}>
              <line x1={x} x2={x} y1={MARGIN} y2={450} strokeWidth="2.4" />
              <line x1={x} x2={x} y1={550} y2={VIEW_HEIGHT - MARGIN} strokeWidth="2.4" />
            </g>
          );
        })}
      </g>

      {/* 九宫斜线 */}
      <g stroke="#6a4726" strokeWidth="2.4" strokeLinecap="round">
        <line x1="350" y1="50" x2="550" y2="250" />
        <line x1="550" y1="50" x2="350" y2="250" />
        <line x1="350" y1="750" x2="550" y2="950" />
        <line x1="550" y1="750" x2="350" y2="950" />
      </g>

      {/* 兵/炮位的传统角标 */}
      <g stroke="#6a4726" strokeWidth="3" opacity="0.62" strokeLinecap="round">
        {MARKER_POINTS.map(([row, col]) => {
          const x = MARGIN + col * CELL;
          const y = MARGIN + row * CELL;
          const corners = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ];
          return corners.map(([dx, dy]) => {
            if ((col === 0 && dx < 0) || (col === 8 && dx > 0)) return null;
            const key = `${row}-${col}-${dx}-${dy}`;
            return (
              <g key={key}>
                <line
                  x1={x + dx * 12}
                  y1={y + dy * 12}
                  x2={x + dx * 27}
                  y2={y + dy * 12}
                />
                <line
                  x1={x + dx * 12}
                  y1={y + dy * 12}
                  x2={x + dx * 12}
                  y2={y + dy * 27}
                />
              </g>
            );
          });
        })}
      </g>

      <rect x="50" y="450" width="800" height="100" fill="rgba(107, 71, 38, 0.06)" />

      <text className="xq-river-text" x="250" y="520" textAnchor="middle">
        楚 河
      </text>
      <text className="xq-river-text" x="650" y="520" textAnchor="middle">
        汉 界
      </text>
    </>
  );
});

interface DragState {
  pointerId: number;
  kind: "piece" | "target";
  from: number;
  to?: number;
  startClientX: number;
  startClientY: number;
  moved: boolean;
  wasSelected: boolean;
}

interface DragGhost {
  from: number;
  x: number;
  y: number;
}

export interface BoardProps {
  board: BoardState;
  turn: Side;
  selected: number | null;
  legalMoves: Move[];
  lastMove: Move | null;
  hint: Move | null;
  checkSquare: number | null;
  canInteract: boolean;
  onSelect: (square: number | null) => void;
  onMove: (move: Move) => void;
}

function boardPoint(
  element: SVGSVGElement,
  event: { clientX: number; clientY: number },
): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * VIEW_WIDTH,
    y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * VIEW_HEIGHT,
  };
}

function pointToSquare(x: number, y: number): number | null {
  const col = Math.round((x - MARGIN) / CELL);
  const row = Math.round((y - MARGIN) / CELL);
  if (col < 0 || col > 8 || row < 0 || row > 9) return null;
  const centerX = MARGIN + col * CELL;
  const centerY = MARGIN + row * CELL;
  if (Math.hypot(x - centerX, y - centerY) > 62) return null;
  return row * 9 + col;
}

export function Board({
  board,
  turn,
  selected,
  legalMoves,
  lastMove,
  hint,
  checkSquare,
  canInteract,
  onSelect,
  onMove,
}: BoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<DragGhost | null>(null);

  const targets = useMemo(() => {
    const set = new Set<number>();
    if (selected === null) return set;
    for (const move of legalMoves) {
      if (moveFrom(move) === selected) set.add(moveTo(move));
    }
    return set;
  }, [legalMoves, selected]);

  const targetsFrom = (from: number): Set<number> => {
    const set = new Set<number>();
    for (const move of legalMoves) {
      if (moveFrom(move) === from) set.add(moveTo(move));
    }
    return set;
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!canInteract || dragRef.current !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    const point = boardPoint(svg, event);
    const sq = pointToSquare(point.x, point.y);
    if (sq === null) return;

    const currentSelected = selected;
    if (currentSelected !== null && targets.has(sq) && sq !== currentSelected) {
      event.preventDefault();
      dragRef.current = {
        pointerId: event.pointerId,
        kind: "target",
        from: currentSelected,
        to: sq,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
        wasSelected: false,
      };
      try {
        svg.setPointerCapture(event.pointerId);
      } catch {
        /* 部分浏览器不支持时退回普通事件流 */
      }
      return;
    }

    const piece = board[sq];
    if (piece !== 0 && sideOfPiece(piece) === turn) {
      event.preventDefault();
      dragRef.current = {
        pointerId: event.pointerId,
        kind: "piece",
        from: sq,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
        wasSelected: currentSelected === sq,
      };
      if (currentSelected !== sq) onSelect(sq);
      try {
        svg.setPointerCapture(event.pointerId);
      } catch {
        /* 部分浏览器不支持时退回普通事件流 */
      }
      return;
    }

    // 点了空白格、非法落点或对方棋子：取消当前选择。
    if (currentSelected !== null) onSelect(null);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const dragState = dragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const svg = svgRef.current;
    if (!svg) return;
    if (dragState.kind !== "piece") return;
    if (
      !dragState.moved &&
      Math.hypot(
        event.clientX - dragState.startClientX,
        event.clientY - dragState.startClientY,
      ) > 6
    ) {
      dragState.moved = true;
    }
    if (dragState.moved) {
      const point = boardPoint(svg, event);
      setDrag({ from: dragState.from, x: point.x, y: point.y });
    }
  };

  const finishDrag = (
    event: ReactPointerEvent<SVGSVGElement>,
    cancelled: boolean,
  ): void => {
    const dragState = dragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    if (cancelled) return;

    const svg = svgRef.current;
    if (!svg) return;
    const point = boardPoint(svg, event);
    const sq = pointToSquare(point.x, point.y);

    if (dragState.kind === "target") {
      if (sq === dragState.to && dragState.to !== undefined) {
        onMove(encodeMove(dragState.from, dragState.to));
        onSelect(null);
      }
      return;
    }

    if (dragState.moved) {
      if (sq !== null && sq !== dragState.from && targetsFrom(dragState.from).has(sq)) {
        onMove(encodeMove(dragState.from, sq));
        onSelect(null);
      } else {
        // 没有拖到合法落点，保留原棋子的选中状态。
        onSelect(dragState.from);
      }
      return;
    }

    // 轻点棋子：再次点击同一枚棋子可取消选择。
    onSelect(dragState.wasSelected ? null : dragState.from);
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    finishDrag(event, false);
  };

  const handlePointerCancel = (event: ReactPointerEvent<SVGSVGElement>) => {
    finishDrag(event, true);
  };

  const targetMarkers = [...targets].map((to) => {
    const x = pointX(to);
    const y = pointY(to);
    if (board[to] !== 0) {
      return (
        <circle
          key={`target-${to}`}
          className="xq-target"
          cx={x}
          cy={y}
          r="48"
          fill="none"
          stroke="#1c6b4d"
          strokeWidth="5"
          opacity="0.82"
        />
      );
    }
    return (
      <circle
        key={`target-${to}`}
        className="xq-target"
        cx={x}
        cy={y}
        r="12"
        fill="#1c6b4d"
        opacity="0.74"
      />
    );
  });

  const pieces = [];
  for (let sq = 0; sq < 90; sq += 1) {
    const code = board[sq];
    if (code === 0) continue;
    const side = sideOfPiece(code);
    const red = side === "red";
    const x = pointX(sq);
    const y = pointY(sq);
    const isDragging = drag?.from === sq;
    pieces.push(
      <g
        key={`piece-${sq}`}
        transform={`translate(${x} ${y})`}
        opacity={isDragging ? 0.32 : 1}
      >
        <circle cx="2" cy="4" r="43" fill="rgba(62, 38, 16, 0.26)" />
        <circle
          r="42"
          fill="url(#xq-piece-ivory)"
          stroke={red ? "#9f2b22" : "#2b211a"}
          strokeWidth="4.5"
        />
        <circle
          r="33"
          fill="none"
          stroke={red ? "#b93228" : "#3a2c22"}
          strokeWidth="2"
          opacity="0.45"
        />
        <text
          className="xq-piece-text"
          y="2"
          textAnchor="middle"
          dominantBaseline="central"
          fill={red ? "#a51e17" : "#241b15"}
        >
          {pieceChar(code)}
        </text>
      </g>,
    );
  }

  const ghostCode = drag ? board[drag.from] : 0;

  return (
    <svg
      ref={svgRef}
      className="xq-board"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      role="application"
      aria-label="中国象棋棋盘：点击棋子后再点击落点，或拖动棋子到落点"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onContextMenu={(event) => event.preventDefault()}
    >
      <BoardGrid />

      {/* 上一步的起点和落点 */}
      {lastMove !== null && (
        <g>
          {[moveFrom(lastMove), moveTo(lastMove)].map((sq, index) => (
            <rect
              key={`last-${index}-${sq}`}
              x={pointX(sq) - 44}
              y={pointY(sq) - 44}
              width="88"
              height="88"
              rx="14"
              fill="rgba(46, 112, 78, 0.2)"
              stroke="rgba(32, 90, 61, 0.38)"
              strokeWidth="2"
            />
          ))}
        </g>
      )}

      {/* 走子提示 */}
      {hint !== null && (
        <g>
          {[moveFrom(hint), moveTo(hint)].map((sq, index) => (
            <circle
              key={`hint-${index}-${sq}`}
              cx={pointX(sq)}
              cy={pointY(sq)}
              r="49"
              fill="none"
              stroke="#2b6cb0"
              strokeWidth="4"
              strokeDasharray="11 8"
              opacity="0.85"
            />
          ))}
        </g>
      )}

      {/* 棋子 */}
      <g>{pieces}</g>

      {/* 当前选中、被将军和可落点 */}
      <g>
        {selected !== null && (
          <circle
            cx={pointX(selected)}
            cy={pointY(selected)}
            r="50"
            fill="none"
            stroke="#f5cb5c"
            strokeWidth="4.5"
          />
        )}
        {checkSquare !== null && (
          <circle
            cx={pointX(checkSquare)}
            cy={pointY(checkSquare)}
            r="49"
            fill="none"
            stroke="#d3382b"
            strokeWidth="5"
            strokeDasharray="11 7"
          />
        )}
        {targetMarkers}
      </g>

      {/* 拖动中的幽灵棋子 */}
      {drag && ghostCode !== 0 && (
        <g transform={`translate(${drag.x} ${drag.y})`} pointerEvents="none" opacity="0.86">
          <circle cx="2" cy="4" r="43" fill="rgba(62, 38, 16, 0.26)" />
          <circle
            r="42"
            fill="url(#xq-piece-ivory)"
            stroke={ghostCode > 0 ? "#9f2b22" : "#2b211a"}
            strokeWidth="4.5"
          />
          <text
            className="xq-piece-text"
            y="2"
            textAnchor="middle"
            dominantBaseline="central"
            fill={ghostCode > 0 ? "#a51e17" : "#241b15"}
          >
            {pieceChar(ghostCode)}
          </text>
        </g>
      )}
    </svg>
  );
}
