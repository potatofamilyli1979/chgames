const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Dice({
  value,
  rolling = false,
  label = "骰子",
}: {
  value: number | null;
  rolling?: boolean;
  label?: string;
}) {
  return (
    <span
      className={`dw-die ${rolling ? "is-rolling" : ""}`}
      role="img"
      aria-label={value ? `${label} ${value} 点` : `${label}尚未掷出`}
      data-value={value ?? ""}
    >
      {value
        ? [0, 1, 2, 3, 4, 5, 6, 7, 8].map((cell) => (
            <span
              key={cell}
              className={`dw-die__pip ${PIPS[value]?.includes(cell) ? "is-on" : ""}`}
            />
          ))
        : <span className="dw-die__blank">·</span>}
    </span>
  );
}
